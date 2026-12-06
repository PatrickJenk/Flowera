# Entwicklungsstand

Stand: 2026-12-06, Meilenstein 2 (Projekte und Zeiterfassung). Repository: GitHub `PatrickJenk/Flowera`, Branch `main`

## Umgesetzt und getestet

| Bereich | Status |
| --- | --- |
| Monorepo, TypeScript strict, Lint, Format, Build | fertig |
| PostgreSQL 18 lokal (eingebettet), Prisma-Migrationen | fertig |
| Mandantentrennung (Guard, RLS, Fremdschlüssel, getrennte DB-Rollen) | fertig, getestet |
| Anmeldung: OIDC (gegen Test-Provider) und lokaler Testmodus | fertig; echter Provider offen |
| Rollen und Berechtigungen inkl. Schutz gegen Rechteausweitung | fertig |
| Module Registry mit Abhängigkeiten, Zyklenprüfung, Branchenvorlagen | fertig |
| Flowera Studio: Mandanten erstellen/ändern/sperren, Module, Branding, Benutzer | fertig (MVP) |
| Kundenportal: Dashboard, dynamische Navigation, Benutzer, Rollen, Audit | fertig (MVP) |
| Modul Kontakte (CRUD, Suche, Firmenzuordnung) | fertig |
| Modul Projekte (Kunde, Status, Laufzeit, Löschschutz) | fertig |
| Modul Zeiterfassung (Wochenansicht, Einreichen, Vier Augen Freigabe, Tageslimit) | fertig (MVP) |
| Audit Log (Plattform und Mandant) | fertig |
| Design System (Tokens, Komponenten, Logos, responsiv, WCAG AA geprüft) | Grundlage fertig |

## Nicht umgesetzt (bewusst)

- Anlagen, Instandhaltung: nur als «geplant» registriert
- Storno freigegebener Zeiten, Zeit-Export, Nummernkreise
- Versionierung und Veröffentlichung von Kundenkonfigurationen, Vorschau, Rollback
- Custom Fields, Form-, Workflow-, Dashboard-Builder
- Globale Suche, Dark Mode (nur vorbereitet), Übersetzungen ausser de-CH
- Backup/Restore, Datenexport, Aufbewahrungsfristen, Monitoring
- Docker-Images für API/Web, Deployment

## Bekannte Risiken

1. **OIDC nur gegen Test-Provider geprüft**: Entra ID ist als Provider entschieden, die Anbindung steht noch aus
2. **Bestehende Mandanten**: Projekte und Zeiterfassung müssen in Studio aktiviert werden (ADR 0007). Die Demomandanten erhalten sie über `flowera db:reset --ja`
3. **CI** ist eingerichtet, läuft aber erst nach einem Push auf GitHub. Das Ergebnis des ersten Laufs ist noch nicht geprüft
4. **Docker Compose** ist vorbereitet, aber nicht ausgeführt
5. **ESLint 9** ist als «deprecated» markiert, aber nötig für die Next.js-Plugins. Upgrade, sobald die Plugins ESLint 10 unterstützen

Details: [TESTING.md](TESTING.md), [SECURITY.md](SECURITY.md)
