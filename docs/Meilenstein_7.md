# Meilenstein 7 | Aufgaben (Phase 3, ohne Kosten)

## Plan
1. Modul **Aufgaben** (`tasks`), abhängig von «Projekte», in allen Branchenvorlagen:
   - Titel, Beschreibung, Priorität (tief, normal, hoch), Fälligkeit (optional), zuständige Person (optional), Projekt (optional)
   - Status offen, in Arbeit, erledigt; Wiedereröffnen möglich
2. Migration `0007_tasks` mit RLS, zusammengesetzten Fremdschlüsseln, CHECK für «erledigt» und additiven Rollenrechten
3. API `t/{slug}/tasks` (Liste mit Filtern, Detail, Erfassen, Ändern inkl. Status, Löschen) mit Audit
4. Kundenportal:
   - Seite «Aufgaben» mit Ansichten (nicht erledigt, mir zugewiesen, überfällig, erledigt, alle) und Schnellaktion «Erledigt»
   - Erfassen und Detailseite
   - Dashboard-Kachel «Meine Aufgaben»
   - Karte «Offene Aufgaben» auf der Projektseite
5. Demodaten, Tests, Dokumentation, Commit und Push

## Annahmen
- Aufgaben sind interne Arbeitslisten, kein Nachweis. Darum sind sie, anders als Instandhaltungsaufträge, nach dem Erledigen nicht gesperrt (ADR 0012).
- Bestehende Mandanten aktivieren das Modul in Studio. Die Demomandanten erhalten es über `flowera db:reset --ja`.

## Dateien
`packages/contracts/src/tasks.ts`, `packages/module-registry/src/manifests.ts`, `docs/Branchenvorlagen.json`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/0007_tasks`, `apps/api/src/tasks/*`, `apps/api/src/tenant/tenant.service.ts` (Dashboard), `apps/api/src/projects/projects.service.ts` (Löschschutz), `apps/api/src/tenancy/provision.ts`, `apps/api/src/demo-data.ts`, Web: `app/t/[slug]/aufgaben/*`, `components/task-form.tsx`, `components/task-status-actions.tsx`, Dashboard, Projektseite, Tests, ADR 0012

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| A1 | Aufgaben sind mandantengetrennt (RLS-Test); fremde Projekte und Personen werden abgewiesen (API 422, Datenbank Fremdschlüssel). |
| A2 | «Erledigt» setzt Zeitpunkt und Person; Wiedereröffnen löscht beides (API-Test, CHECK-Test). |
| A3 | Lesende sehen Aufgaben ohne Aktionen; Mitarbeit darf erfassen und erledigen, aber nicht löschen; deaktiviertes Modul sperrt API und Dashboard (Tests). |
| A4 | Projekte mit Aufgaben sind nicht löschbar (Test). |
| A5 | Liste, Erfassen, Erledigen und Projektkarte funktionieren im Browser mit Tastatur und ohne axe-Verstösse (E2E). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md).
