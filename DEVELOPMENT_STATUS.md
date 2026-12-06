# Entwicklungsstand

Stand: 2026-12-05, Meilenstein 1 (Phase 1 Foundation, inkl. Teile von Phase 2 und Kontakte aus Phase 3)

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
| Audit Log (Plattform und Mandant) | fertig |
| Design System (Tokens, Komponenten, Logos, responsiv, WCAG AA geprüft) | Grundlage fertig |

## Nicht umgesetzt (bewusst)

- Projekte, Zeiterfassung, Anlagen, Instandhaltung: nur als «geplant» registriert
- Versionierung und Veröffentlichung von Kundenkonfigurationen, Vorschau, Rollback
- Custom Fields, Form-, Workflow-, Dashboard-Builder
- Globale Suche, Dark Mode (nur vorbereitet), Übersetzungen ausser de-CH
- Backup/Restore, Datenexport, Aufbewahrungsfristen, Monitoring
- Docker-Images für API/Web, Deployment

## Bekannte Risiken

1. **OneDrive**: Dateisperren (`EBUSY`) und Synchronisation von `node_modules` und Datenbankdateien. Projekt sollte verschoben werden
2. **Kein Git-Repository**: Der Ordner ist noch nicht versioniert. Lockfile `pnpm-lock.yaml` liegt vor
3. **OIDC nur gegen Test-Provider geprüft**: Die Anbindung an Entra ID o. ä. steht noch aus
4. **Docker Compose und CI** sind vorbereitet, aber nicht ausgeführt
5. **ESLint 9** ist als «deprecated» markiert, aber nötig für die Next.js-Plugins. Upgrade, sobald die Plugins ESLint 10 unterstützen

Details: [TESTING.md](TESTING.md), [SECURITY.md](SECURITY.md)
