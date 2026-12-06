# Meilenstein 6 | Sicherung, Wiederherstellung und Exporte (ohne Kosten)

## Plan
1. **Lokale Sicherung und Wiederherstellung (F12):**
   - `pnpm db:backup` schreibt alle Tabellen als JSON Lines nach `.backups/<Zeitpunkt>/`. Ein Manifest hält Zeitpunkt (UTC), Migrationsstand, Zeilenzahl und SHA-256 je Tabelle fest.
   - `pnpm db:restore <Ordner> --ja` stellt in eine **neue** Datenbank wieder her. Die Entwicklungsdatenbank wird nur mit `--ersetzen` überschrieben.
   - Danach werden Zeilenzahlen und Prüfsummen verglichen und ein Protokoll (`restore-protokoll.json`) geschrieben.
   - Nur für lokale Datenbanken. Für den Betrieb gilt ADR 0011.
2. **Wirksame Berechtigungen im Kundenportal:**
   - Der Kontext liefert nur Berechtigungen aktiver Module.
   - Schaltflächen erscheinen dadurch nicht mehr bei deaktivierten Modulen (bekannte Lücke aus Meilenstein 2). Die API sperrte schon bisher korrekt.
3. **CSV-Exporte** für Excel (de-CH, Semikolon, UTF-8 mit BOM, Schutz gegen Formel-Injektion):
   - Zeiteinträge eines Zeitraums: eigene Einträge, oder alle mit `time.entries.read` bzw. `time.entries.approve`
   - Instandhaltungsaufträge mit den Filtern der Liste
   - Jeder Export wird im Audit Log festgehalten.
4. Tests, Dokumentation, Commit und Push

## Annahmen
- Die eingebettete Datenbank enthält kein `pg_dump`. Die Sicherung ist deshalb logisch (Tabelleninhalte) und setzt das Schema über die Migrationen neu auf.
- Für den Betrieb sind `pg_dump` oder die Sicherung eines verwalteten Dienstes vorgesehen. Das erfordert eine Kostenfreigabe.
- Sicherungen enthalten Personendaten. Sie liegen nur lokal (`.backups/` ist in `.gitignore`).
- Beim Wiederherstellen sind Trigger und Fremdschlüsselprüfungen kurz deaktiviert (`session_replication_role = replica`, nur Superuser lokal). Die Daten stammen aus einer konsistenten Sicherung, die in einer einzigen Transaktion gelesen wurde.

## Dateien
`apps/api/src/ops/backup.ts`, `scripts/backup.mjs`, `scripts/restore.mjs`, `scripts/test.mjs`, `apps/api/src/common/csv.ts`, `apps/api/src/time/*`, `apps/api/src/maintenance/*`, `apps/api/src/tenant/tenant.service.ts`, `packages/contracts` (Export-Schemas, Kontext), `apps/web/src/lib/tenant.ts`, `apps/web/src/components/time-export-form.tsx`, Seiten Zeiterfassung, Instandhaltung und «Neu», Tests, ADR 0011

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md). Sicherung im Betrieb ist offen und braucht eine Kostenfreigabe.

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| B1 | Sicherung und Wiederherstellung ergeben identische Zeilenzahlen und Prüfsummen für alle Tabellen (Test). |
| B2 | Nach der Wiederherstellung gelten RLS und Rollen weiterhin (Test). |
| B3 | Wiederherstellen überschreibt ohne ausdrückliche Option keine bestehende Datenbank. |
| P1 | Bei deaktiviertem Modul enthält der Kontext dessen Berechtigungen nicht (Test). |
| X1 | Exporte enthalten nur erlaubte Daten des eigenen Mandanten, sind gegen Formel-Injektion geschützt und werden protokolliert (Tests). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |
