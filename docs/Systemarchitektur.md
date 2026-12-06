# Systemarchitektur | vorgeschlagene ADR 001
Status: vorgeschlagen, vor Implementierung prüfen. TypeScript, pnpm Workspace, Next.js für Web UI, NestJS für API, PostgreSQL, Prisma für Datenzugriff und Migrationen, Docker Compose lokal. Modular Monolith statt Microservices. Versionsstände bei Initialisierung auf kompatible stabile Releases festlegen und Lockfile einchecken.
## Grenzen
apps/web: Kundenportal und Studio mit separaten Routen. apps/api: Authentifizierung, Mandantenkontext, Autorisierung, Modulservices. packages/contracts: validierte DTOs und API Typen. packages/ui: Design Tokens und Komponenten. packages/module-registry: Manifeste, Abhängigkeiten und Versionen. Keine direkten DB Zugriffe aus Web UI.
## Datenmodell
User (globale Identität), Tenant, Membership (userId, tenantId, role), Role, Permission, TenantModule (tenantId, moduleKey, version, enabled), TenantSettings, AuditEvent, Contact, Project, TimeEntry, Asset, MaintenanceOrder. Alle fachlichen Tabellen tragen tenantId; zusammengesetzte Unique Keys und Fremdschlüssel verhindern Cross Tenant Referenzen. Asset parentId bleibt im gleichen Mandanten. Zeit in UTC speichern, Europe/Zurich anzeigen. Geld als Decimal mit Währung, keine Float Berechnung.
## Isolation
Tenant Kontext aus authentifizierter Mitgliedschaft ableiten, niemals aus ungeprüftem Header. Jede Abfrage serverseitig begrenzen. PostgreSQL RLS als zusätzliche Schutzschicht mit nicht privilegierter Laufzeitrolle, transaktionslokalem Kontext und Integrationstests für Connection Pooling. Migrationen mit separater Rolle. Studio Super Admin getrennt autorisieren, keine implizite Einsicht in Kundendaten. Supportzugriff nur zeitlich begrenzt, genehmigt und protokolliert.
## API
REST /api/v1; OpenAPI, Eingabevalidierung, Pagination, konsistente Fehler, Request ID. Modulfreigabe und Permission an jedem Endpunkt prüfen. Externe Integrationen mit getrennten Credentials, Retry, Idempotenz und Audit. Keine direkten SCADA Steuerbefehle.
## Betrieb
Dev, Test, Staging und Produktion getrennt. CI: Lint, Typecheck, Unit, Integration, E2E, Dependency Scan. Datenbankbackup verschlüsselt, Restore testen. Hostingstandort und RPO/RTO mit Pilotkunden vereinbaren. Bei Bedarf dedizierte Datenbank als spätere Option evaluieren.
