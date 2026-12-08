# Meilenstein 12 | Globale Suche (ohne Kosten)

## Plan
1. Contract: Suchanfrage, Bereiche, Treffer und Ergebnis
2. API `GET t/{slug}/search`: nur Bereiche mit Leserecht und aktivem Modul, 5 Treffer pro Bereich mit Total
3. Gemeinsamer Helfer `containsText` gegen `%` und `_` als Platzhalter, in Suche und allen Listen
4. Web: Suchfeld in der Navigation, Ergebnisseite «Suche» mit Links auf Treffer und Listen
5. Tests, Dokumentation, Commit und Push

## Annahmen
- `ILIKE` ohne Index reicht für die MVP-Grösse.
- Suchbegriffe werden nicht protokolliert (Personendaten).

## Dateien
`packages/contracts/src/search.ts`, `apps/api/src/search/search.{service,controller}.ts`, `apps/api/src/common/search.ts`, Listen-Services (Kontakte, Projekte, Aufgaben, Anlagen, Aufträge, Wartungspläne), `apps/api/src/app.module.ts`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/app/t/[slug]/layout.tsx`, `apps/web/src/app/t/[slug]/suche/page.tsx`, Tests, ADR 0017

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| S1 | Suche findet Kontakte, Projekte, Aufgaben, Anlagen und Aufträge, auch über die Auftragsnummer (API- und Browsertest). |
| S2 | Höchstens 5 Treffer pro Bereich mit Total (API-Test). |
| S3 | Nur Bereiche mit aktivem Modul und Leserecht; keine Treffer aus anderen Mandanten; fremder Mandant 403 (API-Test). |
| S4 | `%`, `_` und `\` werden als Text gesucht, in der Suche und in allen Listen (API-Test). |
| S5 | Suchfeld und Ergebnisseite per Tastatur bedienbar, ohne axe-Verstösse (Browsertest). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md).
