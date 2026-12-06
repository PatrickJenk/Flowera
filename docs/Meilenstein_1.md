# Meilenstein 1 | Foundation (Phase 1, F01 bis F06, F07 als Referenzmodul)

## Plan
1. pnpm Workspace, TypeScript strict, Lint, Formatierung, Tests, CI Vorlage
2. PostgreSQL mit Prisma Migrationen, Row Level Security und getrennten Datenbankrollen
3. Anmeldung über OIDC, lokaler Testmodus nur hinter explizitem Schalter
4. Mandanten, Mitgliedschaften, Rollen und Berechtigungen, Audit Log
5. Module Registry mit Abhängigkeiten, Branchenvorlagen und Sperre deaktivierter Module
6. Flowera Studio (Mandantenverwaltung) und Kundenportal (Dashboard, Kontakte, Verwaltung)
7. Synthetische Demodaten für zwei Mandanten, Integrations und Browsertests

## Annahmen
- Auf dem Entwicklungsrechner fehlen Node.js, Docker und PostgreSQL. Node.js und PostgreSQL werden portabel im Projektordner betrieben. Docker Compose bleibt als gleichwertiger Weg vorbereitet.
- «Sichere Passwortverwaltung» bedeutet: Flowera speichert keine Passwörter. Diese Aufgabe übernimmt der OIDC Provider (CLAUDE.md).
- Kontakte (F07) werden vorgezogen, weil Modulsperre und Mandantentrennung nur mit einem echten Fachmodul durchgängig prüfbar sind.
- Nicht umgesetzte Module sind in der Registry als «geplant» gekennzeichnet und können nicht aktiviert werden.

## Dateien
`apps/api`, `apps/web`, `packages/contracts`, `packages/module-registry`, `packages/ui`, `scripts`, `tests/e2e`, `docs/adr`

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| F01 | Install, Lint, Typecheck, Test und Build laufen und sind dokumentiert |
| F02 | Zwei Mandanten vorhanden, Cross Tenant Referenz scheitert in der Datenbank |
| F03 | Nicht berechtigte API Aufrufe liefern 403, kein Datenleck |
| F04 | Modulabhängigkeiten und Zyklen werden geprüft |
| F05 | Mandant aus Vorlage erstellt, Audit Eintrag vorhanden |
| F06 | Deaktivierte Module sind in API und Oberfläche gesperrt, Daten bleiben erhalten |
