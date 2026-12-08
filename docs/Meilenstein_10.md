# Meilenstein 10 | Zeit auf Instandhaltungsaufträge (ohne Kosten)

## Plan
1. Contract: Buchungsziel Projekt oder Auftrag, Filter nach Auftrag, Anzeige des Ziels
2. Migration `0009_time_on_orders`: Spalte, Fremdschlüssel im Mandanten, CHECK «genau ein Ziel»
3. API: Prüfung von Auftrag, Status, Recht und Modul; Zielwechsel beim Bearbeiten; Summen am Auftrag; Löschschutz; CSV-Spalten
4. Web: Auswahl «Buchen auf» in der Zeiterfassung, Karte «Arbeitszeit» mit «Zeit buchen» am Auftrag
5. Demodaten, Tests, Dokumentation, Commit und Push

## Annahmen
- Abgeschlossene Aufträge bleiben buchbar (Nacherfassung), abgebrochene nicht.
- Summen am Auftrag sind ohne Personenbezug für alle mit Leserecht auf Aufträge sichtbar.

## Dateien
`packages/contracts/src/{time,maintenance}.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/0009_time_on_orders`, `apps/api/src/time/time.service.ts`, `apps/api/src/maintenance/maintenance.service.ts`, `apps/api/src/demo-data.ts`, `apps/web/src/components/time-entry-form.tsx`, `apps/web/src/lib/maintenance.ts`, Seiten Zeiterfassung und Auftrag, Tests, ADR 0015

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| Z1 | Zeit auf einen Auftrag erfassen, einreichen und freigeben; der Auftrag zeigt gebuchte und freigegebene Stunden (API- und Browsertest). |
| Z2 | Genau ein Ziel, auch direkt in der Datenbank; fremde Aufträge sind nicht referenzierbar (Contract-, API- und RLS-Test). |
| Z3 | Abgebrochene Aufträge, fehlendes Recht oder gesperrtes Modul verhindern die Buchung (API-Test). |
| Z4 | Aufträge mit Zeit sind nicht löschbar; CSV enthält Auftragsnummer und Auftrag (API- und RLS-Test). |
| Z5 | Formular und Auftragsseite ohne axe-Verstösse; Lesende sehen Summen, aber keine Buchung (E2E). |
| Q | Lint, Typecheck, Tests, Build, E2E und Smoke-Test laufen. Die Ergebnisse stehen in TESTING.md. |

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md).
