# Meilenstein 8 | Wiederkehrende Wartungspläne (ohne Kosten)

## Plan
1. Wartungspläne je Anlage: Intervall in Wochen, Monaten oder Jahren, erste Fälligkeit, Vorlauf, zuständige Person, aktiv oder pausiert
2. Kalendertreue Terminberechnung im Contract (geteilt von API und Tests)
3. Migration `0008_maintenance_plans`: Tabelle mit RLS und Prüfregeln, Planbezug auf Aufträgen, eindeutiger Teilindex «ein offener Auftrag pro Plan», Trigger «Planbezug unveränderlich»
4. API `t/{slug}/maintenance-plans` mit Erzeugung pro Plan und für alle fälligen Pläne; Hintergrundjob im API-Prozess
5. Kundenportal: Seite «Wartungspläne», Erfassen, Detail mit Aufträgen des Plans, Planbezug auf dem Auftrag, «Wartungsplan erfassen» auf der Anlage
6. Demodaten, Tests, Dokumentation, Commit und Push

## Annahmen
- Ein Hintergrundjob im bestehenden API-Prozess genügt für die MVP-Grösse und verursacht keine Kosten (ADR 0013).
- Verpasste Termine werden nicht einzeln nachgeholt; ein Auftrag deckt sie ab.

## Dateien
`packages/contracts/src/maintenance-plans.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/0008_maintenance_plans`, `apps/api/src/maintenance/maintenance-plans.{service,controller}.ts`, `apps/api/src/maintenance/maintenance-scheduler.ts`, `apps/api/src/maintenance/maintenance.service.ts` (gemeinsames Anlegen), `apps/api/src/common/audit.service.ts`, `apps/api/src/config.ts`, `apps/api/src/assets/assets.service.ts`, `apps/api/src/demo-data.ts`, `scripts/dev.mjs`, `.env.example`, Web: `instandhaltung/plaene/*`, `components/maintenance-plan-form.tsx`, `components/plan-generate-button.tsx`, Auftrags- und Anlagenseite, Tests, ADR 0013

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| W1 | Fällige Pläne erzeugen genau einen Auftrag mit Planbezug, Person und Audit; ein zweiter Lauf erzeugt nichts (Test). |
| W2 | Nie zwei offene Aufträge pro Plan, auch nicht direkt in der Datenbank (API- und RLS-Test). |
| W3 | Termine sind kalendertreu (Monatsende, Schaltjahr) und verpasste Termine werden übersprungen (Tests). |
| W4 | Der Hintergrundjob erzeugt nur für Mandanten mit aktivem Modul, im Audit ohne Person (Test). |
| W5 | Pläne sind mandantengetrennt; Pläne mit Aufträgen und Anlagen mit Plänen sind nicht löschbar (Tests). |
| W6 | Erfassen, Erzeugen und Pausieren funktionieren im Browser ohne axe-Verstösse; Lesende sehen keine Aktionen (E2E). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md).
