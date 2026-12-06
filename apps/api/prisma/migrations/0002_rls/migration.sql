-- Mandantentrennung auf Datenbankebene (ADR 0003).
--
-- Rollen (werden vor der Migration angelegt, siehe scripts/lib.mjs bzw. docs/SETUP.md):
--   flowera_owner     Eigentümer, nur für Migrationen und Seeds
--   flowera_app       Laufzeit Datenebene: Fachdaten eines Mandanten, nur mit Mandantenkontext
--   flowera_platform  Laufzeit Kontrollebene: Identität, Sessions, Mandanten, Module.
--                     Hat KEINEN Zugriff auf Fachdaten (z. B. Kontakte).
--
-- Der Mandantenkontext wird transaktionslokal gesetzt: set_config('app.tenant_id', id, true).
-- Ohne Kontext liefert current_tenant_id() NULL und alle Policies verweigern den Zugriff.

CREATE FUNCTION app_current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

REVOKE ALL ON FUNCTION app_current_tenant_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_current_tenant_id() TO flowera_app, flowera_platform;

-- RLS auf allen Tabellen aktivieren
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_modules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contacts" ENABLE ROW LEVEL SECURITY;

-- ===== Datenebene: flowera_app =====
GRANT SELECT ON "tenants", "tenant_modules" TO flowera_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "roles" TO flowera_app;
GRANT SELECT, UPDATE ON "memberships" TO flowera_app;
GRANT SELECT ("id", "email", "display_name", "status") ON "users" TO flowera_app;
GRANT SELECT, INSERT ON "audit_events" TO flowera_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "contacts" TO flowera_app;

CREATE POLICY tenant_isolation ON "tenants" TO flowera_app
  USING ("id" = app_current_tenant_id());
CREATE POLICY tenant_isolation ON "tenant_modules" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id());
CREATE POLICY tenant_isolation ON "roles" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
CREATE POLICY tenant_isolation ON "memberships" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
CREATE POLICY tenant_isolation ON "contacts" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
-- Mandanten sehen ihr eigenes Audit Log, auch Einträge von Flowera Studio zu ihrem Mandanten.
CREATE POLICY tenant_read ON "audit_events" FOR SELECT TO flowera_app
  USING ("tenant_id" = app_current_tenant_id());
CREATE POLICY tenant_insert ON "audit_events" FOR INSERT TO flowera_app
  WITH CHECK ("scope" = 'tenant' AND "tenant_id" = app_current_tenant_id());
-- Benutzer sind nur sichtbar, wenn sie Mitglied des aktuellen Mandanten sind.
CREATE POLICY tenant_members ON "users" FOR SELECT TO flowera_app
  USING (EXISTS (
    SELECT 1 FROM "memberships" m
    WHERE m."user_id" = "users"."id" AND m."tenant_id" = app_current_tenant_id()
  ));

-- ===== Kontrollebene: flowera_platform =====
GRANT SELECT, INSERT, UPDATE ON "users" TO flowera_platform;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions" TO flowera_platform;
GRANT SELECT, INSERT, UPDATE ON "tenants" TO flowera_platform;
GRANT SELECT, INSERT ON "roles" TO flowera_platform;
GRANT SELECT, INSERT, UPDATE ON "memberships" TO flowera_platform;
GRANT SELECT, INSERT, UPDATE ON "tenant_modules" TO flowera_platform;
GRANT SELECT, INSERT ON "audit_events" TO flowera_platform;
-- Bewusst KEIN Grant auf "contacts" und weitere Fachtabellen.

CREATE POLICY platform_all ON "users" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "sessions" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "tenants" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "roles" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "memberships" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "tenant_modules" TO flowera_platform USING (true) WITH CHECK (true);
-- Studio sieht nur Plattform-Ereignisse, nicht das fachliche Audit Log der Mandanten.
CREATE POLICY platform_read ON "audit_events" FOR SELECT TO flowera_platform
  USING ("scope" = 'platform');
CREATE POLICY platform_insert ON "audit_events" FOR INSERT TO flowera_platform
  WITH CHECK ("scope" = 'platform');
