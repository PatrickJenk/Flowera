# Meilenstein 2 | Projekte und Zeiterfassung (F08, F09)

## Plan
1. Module `projects` und `time` in der Registry auf «verfügbar» setzen (Berechtigungen, Navigation, Routen, Datenmodelle, Abhängigkeiten `time → projects → contacts`)
2. Migration `0003_projects_time`: Tabellen `projects` und `time_entries` mit `tenant_id`, zusammengesetzten Fremdschlüsseln, CHECK Regeln, RLS Policies und Grants nach dem Muster aus ADR 0003; Systemrollen erhalten die neuen Leserechte bzw. Erfassungsrechte
3. Gemeinsame Zod Verträge für Projekte und Zeiteinträge
4. API: Projekte (CRUD, Statuswechsel, Kundenbezug), Zeiteinträge (eigene erfassen, einreichen, freigeben, zurückweisen)
5. Kundenportal: Projektliste, Projekt erfassen und bearbeiten, Projektdetail mit erfassten Stunden, Zeiterfassung mit Wochenübersicht und Freigabeliste
6. Demodaten, Integrationstests (RLS, API, Berechtigungen), Browsertest
7. Dokumentation, CHANGELOG, Commit und Push

## Annahmen
- Projektnummern werden manuell erfasst und sind pro Mandant eindeutig. Eine automatische Nummerierung folgt mit der Mandantenkonfiguration.
- Projektstatus: `planned`, `active`, `on_hold`, `completed`, `cancelled`. Zeit kann nur auf geplante oder aktive Projekte erfasst werden.
- Zeit wird in Minuten gespeichert (1 bis 1440 pro Eintrag, höchstens 24 Stunden pro Person und Tag) und mit Datum ohne Uhrzeit erfasst. Einträge in der Zukunft sind nicht erlaubt (Stichtag Europe/Zurich).
- Freigabe nach dem Vier Augen Prinzip: eigene Einträge können nicht selbst freigegeben werden. Freigegebene Einträge sind unveränderlich. Zurückgewiesene Einträge können korrigiert und erneut eingereicht werden.
- Keine Verrechnung, keine Stundensätze und keine Lohndaten (CLAUDE.md: keine Billing Funktionen im MVP).
- Neue Module werden bei bestehenden Mandanten nicht automatisch aktiviert. Die Aktivierung erfolgt bewusst in Flowera Studio und wird protokolliert (ADR 0007). Neue Mandanten aus einer Vorlage erhalten die Module direkt.
- Systemrollen erhalten die neuen Rechte per Datenmigration (nur additive Änderung, keine Daten werden gelöscht).

## Dateien
`packages/module-registry/src/manifests.ts`, `packages/contracts/src/{projects,time}.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/0003_projects_time`, `apps/api/src/{projects,time}`, `apps/api/src/tenancy/provision.ts`, `apps/api/src/demo-data.ts`, `apps/api/test/*`, `apps/web/src/app/t/[slug]/{projekte,zeiterfassung}`, `apps/web/src/components`, `tests/e2e`, `docs`

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| F08.1 | Projekt mit Kunde aus dem eigenen Mandanten erstellen, bearbeiten und Status wechseln |
| F08.2 | Kunde aus fremdem Mandanten: API 422, Datenbank lehnt Referenz ab |
| F08.3 | Projekt mit Zeiteinträgen kann nicht gelöscht werden (409) |
| F09.1 | Eigene Zeit auf aktives Projekt erfassen; Dauer, Datum und Tageslimit validiert |
| F09.2 | Einreichen, Freigeben und Zurückweisen; Selbstfreigabe wird abgelehnt |
| F09.3 | Freigegebene Einträge sind unveränderlich; fremde Einträge ohne Recht unsichtbar |
| F09.4 | `time` lässt sich ohne `projects` nicht aktivieren; `projects` nicht deaktivieren, solange `time` aktiv ist |
| Q | Lint, Typecheck, Tests, Build und E2E laufen erfolgreich, Ergebnisse in docs/TESTING.md |
