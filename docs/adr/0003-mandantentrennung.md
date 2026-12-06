# ADR 0003: Mandantentrennung mit RLS und getrennten Datenbankrollen

Status: angenommen (Meilenstein 1)

## Kontext
Mandantentrennung darf nicht allein vom Anwendungscode abhängen. CLAUDE.md verlangt RLS mit transaktionslokalem Kontext und einer nicht privilegierten Laufzeitrolle. Studio-Administratoren sollen keine implizite Einsicht in Kundendaten haben.

## Entscheidung
- Drei Rollen: `flowera_owner` (Migrationen/Seeds), `flowera_app` (Datenebene), `flowera_platform` (Kontrollebene)
- RLS auf allen Tabellen. Policies für `flowera_app` über `app_current_tenant_id()`, gesetzt per `set_config('app.tenant_id', id, true)` in jeder Transaktion (`TenantDb.run`)
- `flowera_platform` hat keine Grants auf Fachtabellen und sieht nur Audit-Ereignisse mit `scope = 'platform'`
- Zusammengesetzte Fremdschlüssel `(tenant_id, id)` für alle mandanteninternen Verweise
- Spalten-Grants: `flowera_app` liest von `users` nur `id`, `email`, `display_name`, `status`
- Audit Log: Laufzeitrollen dürfen nur INSERT und SELECT

## Konsequenzen
Ein Fehler im Anwendungscode führt nicht zu Cross-Tenant-Zugriff. Die Tests prüfen das direkt auf SQL-Ebene, auch mit einer einzelnen gepoolten Verbindung. Jede neue Fachtabelle braucht `tenant_id`, RLS-Policy, Grants und zusammengesetzte Fremdschlüssel. Das ist eine Checkliste für jedes neue Modul.
