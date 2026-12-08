-- Meilenstein 8: wiederkehrende Wartungspläne.
-- CreateEnum
CREATE TYPE "MaintenanceIntervalUnit" AS ENUM ('week', 'month', 'year');

-- AlterTable
ALTER TABLE "maintenance_orders" ADD COLUMN     "plan_id" UUID;

-- CreateTable
CREATE TABLE "maintenance_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "MaintenanceType" NOT NULL,
    "priority" "MaintenancePriority" NOT NULL DEFAULT 'normal',
    "asset_id" UUID NOT NULL,
    "assignee_id" UUID,
    "interval_value" INTEGER NOT NULL,
    "interval_unit" "MaintenanceIntervalUnit" NOT NULL,
    "start_date" DATE NOT NULL,
    "lead_days" INTEGER NOT NULL DEFAULT 14,
    "next_due_date" DATE NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "maintenance_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "maintenance_plans_tenant_id_active_next_due_date_idx" ON "maintenance_plans"("tenant_id", "active", "next_due_date");

-- CreateIndex
CREATE INDEX "maintenance_plans_tenant_id_asset_id_idx" ON "maintenance_plans"("tenant_id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_plans_tenant_id_id_key" ON "maintenance_plans"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_orders_tenant_id_plan_id_idx" ON "maintenance_orders"("tenant_id", "plan_id");

-- AddForeignKey
ALTER TABLE "maintenance_orders" ADD CONSTRAINT "maintenance_orders_tenant_id_plan_id_fkey" FOREIGN KEY ("tenant_id", "plan_id") REFERENCES "maintenance_plans"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_tenant_id_asset_id_fkey" FOREIGN KEY ("tenant_id", "asset_id") REFERENCES "assets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_tenant_id_assignee_id_fkey" FOREIGN KEY ("tenant_id", "assignee_id") REFERENCES "memberships"("tenant_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ===== Fachliche Regeln =====
ALTER TABLE "maintenance_plans"
  ADD CONSTRAINT "maintenance_plans_title_not_blank" CHECK (length(btrim("title")) > 0),
  ADD CONSTRAINT "maintenance_plans_interval" CHECK ("interval_value" BETWEEN 1 AND 120),
  ADD CONSTRAINT "maintenance_plans_lead_days" CHECK ("lead_days" BETWEEN 0 AND 365),
  ADD CONSTRAINT "maintenance_plans_next_due" CHECK ("next_due_date" >= "start_date");

-- Höchstens ein nicht erledigter Auftrag pro Plan (auch bei gleichzeitiger Erzeugung).
CREATE UNIQUE INDEX "maintenance_orders_one_open_per_plan"
  ON "maintenance_orders" ("plan_id")
  WHERE "plan_id" IS NOT NULL AND "status" IN ('open', 'planned', 'in_progress');

-- Der Planbezug eines Auftrags ist unveränderlich (Erweiterung des Triggers aus 0006).
CREATE OR REPLACE FUNCTION maintenance_orders_guard() RETURNS trigger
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
  IF NEW."plan_id" IS DISTINCT FROM OLD."plan_id" THEN
    RAISE EXCEPTION 'Der Wartungsplan eines Auftrags ist unveränderlich' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION maintenance_orders_guard() FROM PUBLIC;

-- ===== Mandantentrennung (Muster aus 0002_rls) =====
ALTER TABLE "maintenance_plans" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "maintenance_plans" TO flowera_app;
CREATE POLICY tenant_isolation ON "maintenance_plans" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
-- Bewusst KEIN Grant für flowera_platform.
