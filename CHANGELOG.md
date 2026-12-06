# Changelog

## 0.3.0 · Meilenstein 3 Konfigurationsversionen, Logo, Entra ID (2026-12-06)

### Hinzugefügt
- Versionierte Mandantenkonfiguration in Flowera Studio:
  - Umfang: Name, Markenfarbe, Module, Logo
  - Vorschau mit Unterschieden und Abhängigkeitsprüfung
  - Veröffentlichen mit optimistischer Sperre
  - Rücksetzen auf frühere Versionen als neue Version
  - lückenlose, unveränderliche Historie, auch für Einzeländerungen
- Logo-Upload pro Mandant:
  - PNG, JPEG, WebP bis 256 KB, Typprüfung per Dateisignatur
  - Auslieferung mit strikten Headern, Anzeige im Kundenportal
- OIDC:
  - konfigurierbarer Claim für die E-Mail-Bestätigung (`OIDC_EMAIL_VERIFIED_CLAIM`, Entra ID: `xms_edov`)
  - optionale `amr`-Pflicht für Plattform-Administratoren (`OIDC_ADMIN_REQUIRED_AMR`)
- `docs/ENTRA_ID.md` (Einrichtung, Kontoverknüpfung, MFA, Checkliste), ADR 0008, docs/Meilenstein_3.md
- Migration `0004_config_versions_assets`:
  - Tabellen mit RLS und reinen Anfüge-Grants
  - Ausgangsversion für bestehende Mandanten
  - Fremdschlüssel gegen fremde Logos
- Tests: 12 neue Integrationstests (Konfiguration, Logo, OIDC, Datenbank), 1 Registry-Test, 1 Browsertest

## 0.2.0 · Meilenstein 2 Projekte und Zeiterfassung (2026-12-06)

### Hinzugefügt
- Modul **Projekte** (F08):
  - Projektnummer eindeutig pro Mandant, Status, Kunde aus Kontakten, Laufzeit
  - Suche, Filter
  - Löschschutz bei erfasster Zeit, kein Abschluss mit offenen Einreichungen
- Modul **Zeiterfassung** (F09):
  - eigene Zeit erfassen, Wochenübersicht, Dauer als «1:30», «1,5» oder «90m»
  - Tageslimit von 24 Stunden, keine Zeit in der Zukunft
  - Einreichen, Freigeben und Zurückweisen nach dem Vier Augen Prinzip
- Migration `0003_projects_time`:
  - RLS und Grants wie bisher
  - zusammengesetzte Fremdschlüssel für Kunde, Projekt, Person und Prüfer
  - CHECK-Regeln
  - Trigger, der freigegebene Zeiteinträge unveränderlich macht
- Systemrollen «Mitarbeit» und «Lesezugriff» erhalten die neuen Rechte per additiver Datenmigration
- Dashboard: offene Projekte, eigene Zeit der letzten 7 Tage, offene Freigaben
- Demodaten: Projekte und Zeiteinträge für beide Mandanten
- Tests: 17 neue Integrationstests, 3 Vertragstests, 3 Browsertests
- ADR 0007, docs/Meilenstein_2.md

### Geändert
- Das Arbeitsverzeichnis ist jetzt `C:\dev\flowera-platform` (Git, GitHub), OneDrive dient nur noch als Sicherung.
- Branchenvorlagen aktivieren Projekte und Zeiterfassung direkt bei neuen Mandanten.
- Ein Kontakt, der Kunde eines Projekts ist, kann nicht gelöscht werden (409 `CONTACT_IN_USE`).

### Behoben
- Lokale Datenbank: `start()` hing mit `logging_collector`. Eine hängende eigene Instanz wird jetzt über `pg_ctl` beendet.
- E2E-Tests stoppen die selbst gestartete Datenbank im `globalTeardown`. Playwright beendet nur den Webserver-Prozess.

## 0.1.0 · Meilenstein 1 Foundation (2026-12-05)

### Hinzugefügt
- pnpm-Monorepo mit Next.js 16, NestJS 12, Prisma 7, PostgreSQL 18, TypeScript 6 (strict)
- Portable lokale Umgebung: `flowera.cmd` (Node.js 24 mit Prüfsumme), eingebettete PostgreSQL
- Mandantentrennung mit Row Level Security, getrennten Datenbankrollen und zusammengesetzten Fremdschlüsseln
- Anmeldung über OIDC (PKCE) und lokalen Testmodus hinter Entwicklungsschalter
- Rollen und Berechtigungen mit Schutz gegen Rechteausweitung
- Module Registry mit Abhängigkeiten, Zyklenprüfung und Branchenvorlagen (Energie, Ingenieurwesen, Handwerk)
- Flowera Studio: Mandanten, Module, Branding, Benutzer, Plattform-Audit
- Kundenportal: Dashboard, dynamische Navigation, Kontakte, Benutzer, Rollen, Audit Log
- Design System (`packages/ui`) auf Basis der Flowera Design Tokens und Logos
- Synthetische Demodaten für zwei Mandanten
- 68 Unit-/Integrationstests, 8 Browsertests mit WCAG-Prüfung
- Dokumentation: Architektur, Setup, Security, Tests, API, ADRs, Roadmap, Backlog, Status

### Geändert
- `.env.example`: getrennte Datenbankrollen statt einer `DATABASE_URL`, lokaler Testmodus-Schalter
- `.gitignore`: `.tools/`, generierter Prisma Client, Build-Verzeichnisse

## Planung 0.0.0
Projektstruktur, Spezifikationen und Assets vorbereitet. Keine Implementierung.
