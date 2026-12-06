-- Meilenstein 5: Instandhaltung (F11).
-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('inspection', 'preventive', 'corrective', 'fault');

-- CreateEnum
CREATE TYPE "MaintenancePriority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('open', 'planned', 'in_progress', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "maintenance_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "MaintenanceType" NOT NULL,
    "priority" "MaintenancePriority" NOT NULL DEFAULT 'normal',
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'open',
    "asset_id" UUID NOT NULL,
    "assignee_id" UUID,
    "due_date" DATE NOT NULL,
    "completed_at" TIMESTAMPTZ(3),
    "completed_by_id" UUID,
    "result_note" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "maintenance_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "maintenance_orders_tenant_id_status_due_date_idx" ON "maintenance_orders"("tenant_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "maintenance_orders_tenant_id_asset_id_idx" ON "maintenance_orders"("tenant_id", "asset_id");

-- CreateIndex
CREATE INDEX "maintenance_orders_tenant_id_assignee_id_idx" ON "maintenance_orders"("tenant_id", "assignee_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_orders_tenant_id_id_key" ON "maintenance_orders"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_orders_tenant_id_sequence_key" ON "maintenance_orders"("tenant_id", "sequence");

-- AddForeignKey
ALTER TABLE "maintenance_orders" ADD CONSTRAINT "maintenance_orders_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_orders" ADD CONSTRAINT "maintenance_orders_tenant_id_asset_id_fkey" FOREIGN KEY ("tenant_id", "asset_id") REFERENCES "assets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_orders" ADD CONSTRAINT "maintenance_orders_tenant_id_assignee_id_fkey" FOREIGN KEY ("tenant_id", "assignee_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_orders" ADD CONSTRAINT "maintenance_orders_tenant_id_completed_by_id_fkey" FOREIGN KEY ("tenant_id", "completed_by_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Fachliche Regeln =====
ALTER TABLE "maintenance_orders"
  ADD CONSTRAINT "maintenance_orders_sequence_positive" CHECK ("sequence" > 0),
  ADD CONSTRAINT "maintenance_orders_title_not_blank" CHECK (length(btrim("title")) > 0),
  -- Abschluss nur mit Zeitpunkt und Person, und nur im Status «abgeschlossen».
  ADD CONSTRAINT "maintenance_orders_completion" CHECK (
    ("status" = 'completed') = ("completed_at" IS NOT NULL AND "completed_by_id" IS NOT NULL)
  ),
  -- Abschluss und Abbruch verlangen eine Bemerkung.
  ADD CONSTRAINT "maintenance_orders_result_note" CHECK (
    "status" NOT IN ('completed', 'cancelled') OR length(btrim(coalesce("result_note", ''))) > 0
  );

-- Statusablauf und Unveränderlichkeit abgeschlossener oder abgebrochener Aufträge.
-- Gilt für alle Schreibwege, auch für die Eigentümerrolle.
CREATE FUNCTION maintenance_orders_guard() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF OLD."status" IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Abgeschlossene oder abgebrochene Aufträge sind unveränderlich' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'open' THEN
      RAISE EXCEPTION 'Nur offene Aufträge können gelöscht werden' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."status" <> OLD."status" AND NOT (
    (OLD."status" = 'open' AND NEW."status" IN ('planned', 'in_progress', 'cancelled')) OR
    (OLD."status" = 'planned' AND NEW."status" IN ('open', 'in_progress', 'cancelled')) OR
    (OLD."status" = 'in_progress' AND NEW."status" IN ('planned', 'completed', 'cancelled'))
  ) THEN
    RAISE EXCEPTION 'Statuswechsel % -> % nicht erlaubt', OLD."status", NEW."status" USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."sequence" <> OLD."sequence" THEN
    RAISE EXCEPTION 'Auftragsnummer ist unveränderlich' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION maintenance_orders_guard() FROM PUBLIC;

CREATE TRIGGER maintenance_orders_guard
  BEFORE UPDATE OR DELETE ON "maintenance_orders"
  FOR EACH ROW EXECUTE FUNCTION maintenance_orders_guard();

-- Neue Aufträge beginnen offen oder geplant.
CREATE FUNCTION maintenance_orders_initial() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF NEW."status" NOT IN ('open', 'planned') THEN
    RAISE EXCEPTION 'Neue Aufträge beginnen offen oder geplant' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION maintenance_orders_initial() FROM PUBLIC;
CREATE TRIGGER maintenance_orders_initial
  BEFORE INSERT ON "maintenance_orders"
  FOR EACH ROW EXECUTE FUNCTION maintenance_orders_initial();

-- ===== Mandantentrennung (Muster aus 0002_rls) =====
ALTER TABLE "maintenance_orders" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "maintenance_orders" TO flowera_app;
CREATE POLICY tenant_isolation ON "maintenance_orders" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
-- Bewusst KEIN Grant für flowera_platform.

-- ===== Systemrollen (nur additiv) =====
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['maintenance.read', 'maintenance.write']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'member';
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['maintenance.read']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'viewer';
