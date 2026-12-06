# Meilenstein 5 | Instandhaltung (F11, Energy MVP)

## Plan
1. Modul `maintenance` verfügbar machen (abhängig von `assets`):
   - Berechtigungen `maintenance.read`, `maintenance.write`, `maintenance.delete`
   - Navigation «Instandhaltung»
   - Systemrollen additiv erweitern: Mitarbeit lesen und bearbeiten, Lesezugriff lesen
2. Migration `0006_maintenance`, Tabelle `maintenance_orders`:
   - Auftragsnummer pro Mandant fortlaufend (`IH-000001`), unter Sperre vergeben
   - Anlage Pflicht, zusammengesetzter Fremdschlüssel (gleicher Mandant)
   - zuständige Person optional, nur Mitglieder des Mandanten (zusammengesetzter Fremdschlüssel)
   - Art (Inspektion, Wartung, Instandsetzung, Störung), Priorität, Fälligkeit, Status
   - CHECK-Regeln: Abschluss mit Zeitpunkt, Person und Bemerkung, Abbruch mit Begründung
   - Trigger: abgeschlossene und abgebrochene Aufträge sind unveränderlich und nicht löschbar
   - RLS und Grants nach Muster
3. API:
   - Liste mit Filtern (Status, Anlage, eigene, überfällig) und Detail
   - Erfassen, Bearbeiten, Löschen (nur offen)
   - Statuswechsel nach festem Ablauf mit Audit (von, nach)
   - Anlagen mit Aufträgen sind nicht löschbar (409)
   - Dashboard: offene und überfällige Aufträge
4. Kundenportal:
   - Liste mit Filtern und Überfällig-Hinweis
   - Detail mit Statusaktionen
   - Aufträge auf der Anlagenseite, Erfassen direkt aus einer Anlage
5. Demodaten, Tests, Dokumentation, Commit und Push

## Statusablauf
| Von | Nach |
| --- | --- |
| Offen | Geplant, In Arbeit, Abgebrochen |
| Geplant | Offen, In Arbeit, Abgebrochen |
| In Arbeit | Geplant, Abgeschlossen, Abgebrochen |
| Abgeschlossen, Abgebrochen | endgültig |

## Annahmen
- Ein Auftrag betrifft genau eine Anlage. Sammelaufträge und Arbeitspläne folgen später.
- «Überfällig» bedeutet: Fälligkeit vor heute (Europe/Zurich) und Auftrag nicht abgeschlossen oder abgebrochen. Das wird berechnet, nicht gespeichert.
- Wiederkehrende Wartungspläne, Material, Kosten und Zeitbuchung auf Aufträge sind nicht Teil des MVP (Backlog).
- Keine Anbindung an Leitsysteme oder Messwerte (CLAUDE.md).

## Dateien
`packages/module-registry` (Modul verfügbar), `packages/contracts/src/maintenance.ts`, Migration `0006_maintenance`, `apps/api/src/maintenance/*`, `apps/api/src/assets/assets.service.ts` (Löschschutz), `apps/api/src/tenant/tenant.service.ts` (Dashboard), `apps/api/src/demo-data.ts`, `apps/web/src/app/t/[slug]/instandhaltung/*`, `apps/web/src/components/maintenance-*.tsx`, Tests, ADR 0010

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md). Damit ist der Umfang des Energy MVP umgesetzt. Offen sind das Review und die Validierung mit dem Pilotkunden.

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| F11.1 | Aufträge mit Anlage, Fälligkeit, Priorität und zuständiger Person erfassen. Fremde Anlagen und Personen werden abgelehnt (API 422, Datenbank Fremdschlüssel). |
| F11.2 | Nur erlaubte Statuswechsel. Jeder Wechsel wird mit «von» und «nach» protokolliert. |
| F11.3 | Abgeschlossene und abgebrochene Aufträge sind unveränderlich, auch auf Datenbankebene. |
| F11.4 | Überfällige Aufträge sind in Liste und Dashboard erkennbar. |
| F11.5 | Mandantentrennung über RLS und API getestet. Die Kontrollebene hat keinen Zugriff. |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |
