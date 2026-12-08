-- Meilenstein 10: Zeit auf Instandhaltungsaufträge buchen (ADR 0015).
-- Nicht destruktiv: project_id wird nur optional, bestehende Einträge behalten ihr Projekt.

-- AlterTable
ALTER TABLE "time_entries" ADD COLUMN     "maintenance_order_id" UUID,
ALTER COLUMN "project_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "time_entries_tenant_id_maintenance_order_id_idx" ON "time_entries"("tenant_id", "maintenance_order_id");

-- AddForeignKey (zusammengesetzt: nur Aufträge desselben Mandanten)
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_maintenance_order_id_fkey" FOREIGN KEY ("tenant_id", "maintenance_order_id") REFERENCES "maintenance_orders"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Genau ein Buchungsziel: Projekt ODER Auftrag.
ALTER TABLE "time_entries"
  ADD CONSTRAINT "time_entries_one_target" CHECK (num_nonnulls("project_id", "maintenance_order_id") = 1);

-- RLS und Grants der Tabelle gelten unverändert (0003_projects_time); neue Spalte ohne eigene Rechte.
