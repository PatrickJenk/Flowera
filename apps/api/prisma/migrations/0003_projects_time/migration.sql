-- Meilenstein 2: Projekte (F08) und Zeiterfassung (F09).

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('planned', 'active', 'on_hold', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "TimeEntryStatus" AS ENUM ('draft', 'submitted', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'planned',
    "customer_id" UUID,
    "start_date" DATE,
    "end_date" DATE,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "status" "TimeEntryStatus" NOT NULL DEFAULT 'draft',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reject_reason" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "time_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "projects_tenant_id_customer_id_idx" ON "projects"("tenant_id", "customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_tenant_id_id_key" ON "projects"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "projects_tenant_id_number_key" ON "projects"("tenant_id", "number");

-- CreateIndex
CREATE INDEX "time_entries_tenant_id_user_id_date_idx" ON "time_entries"("tenant_id", "user_id", "date");

-- CreateIndex
CREATE INDEX "time_entries_tenant_id_project_id_idx" ON "time_entries"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "time_entries_tenant_id_status_idx" ON "time_entries"("tenant_id", "status");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_customer_id_fkey" FOREIGN KEY ("tenant_id", "customer_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_project_id_fkey" FOREIGN KEY ("tenant_id", "project_id") REFERENCES "projects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_reviewed_by_id_fkey" FOREIGN KEY ("tenant_id", "reviewed_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Fachliche Regeln in der Datenbank =====
ALTER TABLE "projects"
  ADD CONSTRAINT "projects_number_format" CHECK ("number" ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,29}$'),
  ADD CONSTRAINT "projects_name_not_blank" CHECK (length(btrim("name")) > 0),
  ADD CONSTRAINT "projects_dates_ordered" CHECK ("end_date" IS NULL OR "start_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "time_entries"
  ADD CONSTRAINT "time_entries_minutes_range" CHECK ("minutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "time_entries_description_not_blank" CHECK (length(btrim("description")) > 0),
  -- Geprüfte Einträge tragen Prüfer und Zeitpunkt, offene nicht.
  ADD CONSTRAINT "time_entries_review_consistent" CHECK (
    ("status" IN ('approved', 'rejected')) = ("reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "time_entries_reject_reason" CHECK (("status" = 'rejected') = ("reject_reason" IS NOT NULL)),
  -- Vier Augen Prinzip: niemand prüft die eigenen Zeiten.
  ADD CONSTRAINT "time_entries_no_self_review" CHECK ("reviewed_by_id" IS NULL OR "reviewed_by_id" <> "user_id");

-- Freigegebene Zeiteinträge sind unveränderlich, auch bei einem Fehler im Anwendungscode.
CREATE FUNCTION time_entries_protect_approved() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF OLD."status" = 'approved' THEN
    RAISE EXCEPTION 'Freigegebene Zeiteinträge sind unveränderlich' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION time_entries_protect_approved() FROM PUBLIC;

CREATE TRIGGER time_entries_protect_approved
  BEFORE UPDATE OR DELETE ON "time_entries"
  FOR EACH ROW EXECUTE FUNCTION time_entries_protect_approved();

-- ===== Mandantentrennung (Muster aus 0002_rls) =====
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "time_entries" ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON "projects", "time_entries" TO flowera_app;

CREATE POLICY tenant_isolation ON "projects" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
CREATE POLICY tenant_isolation ON "time_entries" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
-- Bewusst KEIN Grant für flowera_platform (Kontrollebene sieht keine Fachdaten).

-- ===== Systemrollen erhalten die neuen Rechte (nur additiv) =====
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['projects.read', 'projects.write', 'time.entries.own']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'member';
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['projects.read']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'viewer';
