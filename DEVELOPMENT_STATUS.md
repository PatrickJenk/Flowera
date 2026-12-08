# Entwicklungsstand

Stand: 2026-12-08, Meilenstein 12 (Globale Suche). Repository: GitHub `PatrickJenk/Flowera`, Branch `main`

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
| Studio: versionierte Konfiguration mit Vorschau und Rücksetzen, Logo-Upload | fertig (MVP) |
| OIDC: konfigurierbarer E-Mail-Claim, MFA-Pflicht für Plattform-Admins (optional) | fertig, gegen Test-Provider geprüft |
| Modul Anlagen (Hierarchie, Standort WGS84, Baumansicht, Zyklen- und Tiefenschutz in API und Datenbank) | fertig (MVP) |
| Modul Instandhaltung (Aufträge, Statusablauf, Überfällig, unveränderliche Erledigung) | fertig (MVP) |
| Lokale Sicherung und Wiederherstellung mit Prüfprotokoll | fertig (lokal), Betrieb offen |
| CSV-Export Zeiterfassung und Instandhaltung | fertig |
| Modul Aufgaben (Zuständigkeit, Fälligkeit, Projektbezug, Dashboard, Projektkarte) | fertig (MVP) |
| Wiederkehrende Wartungspläne mit automatischer Auftragserzeugung (Hintergrundjob) | fertig (MVP) |
| Container-Images (API, Migration, Web), Compose für den Betrieb, Produktions-Smoke-Test | fertig; Images in CI und lokal mit Docker gebaut, Compose lokal gestartet und geprüft |
| Zeit auf Instandhaltungsaufträge mit Freigabe und Ausweis am Auftrag | fertig (MVP) |
| Anlagen-Import aus CSV mit Prüfung pro Zeile, Hierarchie und Vorlage | fertig (nur Neuanlage) |
| Globale Suche über alle lesbaren Bereiche | fertig (ILIKE, ohne Volltext) |
| Audit Log (Plattform und Mandant) | fertig |
| Design System (Tokens, Komponenten, Logos, responsiv, WCAG AA geprüft) | Grundlage fertig |

## Nicht umgesetzt (bewusst)

- Instandhaltung: kein Material, keine Kosten (Zeitbuchung seit ADR 0015), keine Pläne pro Anlagentyp (ADR 0013)
- Anlagen: keine Karte, kein PostGIS, keine Fachkataloge (ADR 0009)
- Storno freigegebener Zeiten, Nummernkreise
- Aufgaben: keine Benachrichtigungen, Unteraufgaben, Kommentare oder Anhänge (ADR 0012)
- Dokumente (Objektspeicher mit Virenprüfung)
- Custom Fields, Form-, Workflow-, Dashboard-Builder
- Globale Suche, Dark Mode (nur vorbereitet), Übersetzungen ausser de-CH
- Backup und Restore im Betrieb (verschlüsselt, automatisch), Aufbewahrungsfristen, Monitoring. Lokal vorhanden (ADR 0011)
- Deployment, Registry und Hosting (Images sind vorbereitet, ADR 0014; Kostenfreigabe vor dem Go-live)

## Bekannte Risiken

1. **OIDC nur gegen Test-Provider geprüft**: Entra ID ist entschieden und dokumentiert (docs/ENTRA_ID.md). Ein Test mit echtem Entra Mandanten und echten Claims steht aus
2. **Bestehende Mandanten**: Projekte, Zeiterfassung, Aufgaben, Anlagen und Instandhaltung müssen in Studio aktiviert werden (ADR 0007). Die Demomandanten erhalten sie über `flowera db:reset --ja`
3. **CI** läuft auf GitHub Actions grün (2026-12-08, Commit `cfa999f`: Prüfungen, Tests, E2E, Smoke-Test, drei Images). Frühere Läufe scheiterten an der fehlenden Freigabe des Linux-Build-Skripts von `embedded-postgres`
4. **Container-Betrieb** ist lokal mit Docker Desktop geprüft (2026-12-08), aber ohne TLS, echten OIDC-Anbieter und Zielhosting. Diese folgen mit der Kostenfreigabe vor dem Go-live
5. **ESLint 9** ist als «deprecated» markiert, aber nötig für die Next.js-Plugins. Upgrade, sobald die Plugins ESLint 10 unterstützen

Details: [TESTING.md](TESTING.md), [SECURITY.md](SECURITY.md)
