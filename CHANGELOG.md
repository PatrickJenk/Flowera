# Changelog

## 0.12.0 · Meilenstein 12 Globale Suche (2026-12-08)

### Hinzugefügt
- **Globale Suche** über Kontakte, Projekte, Aufgaben, Anlagen und Instandhaltungsaufträge; nur Bereiche mit Leserecht und aktivem Modul
- Suchfeld in der Navigation (auch mobil), Seite «Suche» mit höchstens 5 Treffern pro Bereich und Link «Alle N anzeigen»
- Auftragsnummern auch als «IH-000001» oder «1»
- ADR 0017, docs/Meilenstein_12.md
- Tests: 4 API-Tests, 1 Browsertest

### Behoben
- `%` und `_` wirkten in allen Listensuchen als Platzhalter (Suche nach «%» fand alles). Sie werden jetzt als Text gesucht.

## 0.11.0 · Meilenstein 11 Anlagen-Import (2026-12-08)

### Hinzugefügt
- **Anlagen aus CSV importieren** (Excel, Semikolon oder Komma, UTF-8 oder ANSI), mit Vorlage zum Herunterladen
- Zwei Schritte: «Datei prüfen» zeigt jede Zeile mit ihren Fehlern; «Importieren» speichert nur, wenn alle Zeilen gültig sind, in einer Transaktion
- Hierarchie über «Übergeordnete Nummer» (bestehende Anlage oder Zeile derselben Datei), mit Prüfung von Zyklen und höchstens 8 Ebenen
- Typ und Status als Bezeichnung oder Schlüssel, Datum als TT.MM.JJJJ, Koordinaten mit Komma
- Schaltfläche «Importieren» in der Anlagenliste (nur mit Schreibrecht), Audit-Eintrag `asset.import`
- ADR 0016, docs/Meilenstein_11.md
- Tests: 3 API-Tests, 2 Contract-Tests, 2 Browsertests

## 0.10.1 · Container-Test mit Docker (2026-12-08)

### Geprüft
- `docker-compose.prod.yml` lokal mit Docker Desktop gebaut und gestartet: Migration, Gesundheit, Sicherheitsheader, Testmodus gesperrt, Nicht-root, schreibgeschützt, Neustart mit Daten (TESTING.md)

### Behoben
- Ist der OIDC-Anbieter nicht erreichbar, leitet die Anmeldung mit dem Hinweis «Der Anmeldedienst ist zurzeit nicht erreichbar» zur Login-Seite zurück (vorher Fehler 500)

## 0.10.0 · Meilenstein 10 Zeit auf Instandhaltungsaufträge (2026-12-08)

### Hinzugefügt
- Zeit kann auf einen **Instandhaltungsauftrag** statt auf ein Projekt gebucht werden, mit demselben Ablauf (Einreichen, Vier Augen Freigabe, Tageslimit)
- Zeiterfassung: Auswahl «Buchen auf» (Projekt oder Instandhaltungsauftrag); Spalte «Projekt / Auftrag»
- Auftrag: Karte «Arbeitszeit» mit gebuchten und freigegebenen Stunden, Schaltfläche «Zeit buchen»
- CSV-Export der Zeiterfassung: Spalten «Auftragsnummer» und «Auftrag»
- Migration `0009_time_on_orders` (nicht destruktiv): Fremdschlüssel im Mandanten, Prüfregel «genau ein Ziel»
- Demodaten: freigegebene Zeit auf dem abgeschlossenen Auftrag «Reinigung PV-Module»
- ADR 0015, docs/Meilenstein_10.md
- Tests: 3 API-Tests, 1 RLS-Test, 1 Contract-Test, 2 Browsertests

### Geändert
- Aufträge mit gebuchter Zeit können nicht gelöscht werden (409 `ORDER_HAS_TIME`).
- API: `TimeEntry.project` kann `null` sein; neu `TimeEntry.maintenanceOrder` und Filter `maintenanceOrderId`.

## 0.9.0 · Meilenstein 9 Container-Images (2026-12-08)

### Hinzugefügt
- `Dockerfile` mit den Zielen `api`, `migrate` und `web` (Node 24 slim, Benutzer `node`, Healthchecks), `.dockerignore`
- `docker-compose.prod.yml`: Datenbank mit Rollen-Init, Migration als eigener Schritt, API und Web gehärtet (`read_only`, `cap_drop`, `no-new-privileges`), Pflichtwerte für Passwörter und OIDC
- `pnpm smoke:prod`: baut die Produktionsbündel und prüft sie lokal ohne Docker (7 Prüfungen)
- CI: Smoke-Test und Build der drei Images ohne Push, Prüfung «nicht root»
- ADR 0014, docs/Meilenstein_9.md

### Geändert
- Web: `output: 'standalone'`; `/api` wird zur Laufzeit über `apps/web/src/proxy.ts` an `API_INTERNAL_URL` weitergeleitet (vorher beim Build festgelegt)
- Pakete deklarieren ihre veröffentlichten Dateien (`files`)

## 0.8.0 · Meilenstein 8 Wartungspläne (2026-12-08)

### Hinzugefügt
- **Wiederkehrende Wartungspläne** in der Instandhaltung:
  - Intervall in Wochen, Monaten oder Jahren, erste Fälligkeit, Vorlauf in Tagen, zuständige Person, aktiv oder pausiert
  - kalendertreue Termine ab der ersten Fälligkeit (Monatsende und Schaltjahr)
  - höchstens ein offener Auftrag pro Plan; verpasste Termine werden übersprungen und im Audit gezählt
- Hintergrundjob im API-Prozess, stündlich (`MAINTENANCE_SCHEDULER_MINUTES`, 0 = aus); Schaltflächen «Fällige Pläne jetzt prüfen» und «Auftrag jetzt erzeugen»
- Seiten «Wartungspläne», «Neuer Wartungsplan» und Plandetail mit den erzeugten Aufträgen; Auftrag zeigt seinen Plan; Anlage bietet «Wartungsplan erfassen»
- Migration `0008_maintenance_plans`: RLS, Prüfregeln, eindeutiger Teilindex «ein offener Auftrag pro Plan», Planbezug unveränderlich (Trigger)
- Demodaten: vier Pläne für die Demo Energie AG, einer davon pausiert
- ADR 0013, docs/Meilenstein_8.md
- Tests: 5 API-Tests, 2 RLS-Tests, 3 Contract-Tests, 2 Browsertests

### Geändert
- Anlagen mit Wartungsplänen können nicht gelöscht werden (409 `ASSET_HAS_PLANS`).
- Der Sicherungstest liest den erwarteten Migrationsstand aus dem Migrationsordner.

## 0.7.0 · Meilenstein 7 Aufgaben (2026-12-08)

### Hinzugefügt
- Modul **Aufgaben** (Phase 3), abhängig von «Projekte», in allen Branchenvorlagen:
  - Titel, Beschreibung, Priorität, Fälligkeit, zuständige Person und Projekt (alles ausser Titel optional)
  - Status offen, in Arbeit, erledigt; erledigte Aufgaben können wieder geöffnet werden
  - Ansichten: nicht erledigt, mir zugewiesen, überfällig, erledigt, alle; Suche auch nach Projekt
  - Schnellaktion «Erledigt» direkt in der Liste
- Dashboard-Kachel «Meine Aufgaben» mit Anzahl überfälliger Aufgaben
- Projektseite: Karte «Offene Aufgaben» mit Link «Aufgabe erfassen»
- Migration `0007_tasks`: RLS, zusammengesetzte Fremdschlüssel, CHECK für «erledigt», Rechte für Systemrollen (additiv)
- Audit-Texte für Aufgaben und Exporte
- ADR 0012, docs/Meilenstein_7.md
- Tests: 4 API-Tests, 2 RLS-Tests, 2 Browsertests

### Geändert
- Projekte mit Aufgaben können nicht gelöscht werden (409 `PROJECT_IN_USE`).
- Navigation: «Aufgaben» steht nach «Zeiterfassung».

## 0.6.0 · Meilenstein 6 Sicherung, Wiederherstellung und Exporte (2026-12-07)

### Hinzugefügt
- `pnpm db:backup`: logische Sicherung der lokalen Datenbank nach `.backups/` mit Manifest (Migrationsstand, Zeilenzahlen, SHA-256)
- `pnpm db:restore <ordner> --ja [--ersetzen]`:
  - Wiederherstellung standardmässig in eine neue Datenbank
  - Prüfung von Prüfsummen und Migrationsstand
  - Abbruch bei nicht leerem Ziel
  - Protokolldatei
- CSV-Export (Excel, de-CH):
  - Zeiterfassung pro Zeitraum (eigene oder alle Personen mit Recht)
  - Instandhaltung mit den Filtern der Liste
  - Schutz gegen Formel-Injektion, Audit-Eintrag
- Kundenportal: Export-Formular in der Zeiterfassung, CSV-Link in der Instandhaltung
- Kontext enthält `enabledModules`; Seiten melden «Modul nicht aktiviert» statt «keine Berechtigung»
- ADR 0011, docs/Meilenstein_6.md
- Tests: 3 Sicherungs- und Wiederherstellungstests (inkl. RLS und Trigger nach dem Restore), 4 Export- und CSV-Tests, 1 Browsertest

### Geändert
- Der Kontext liefert nur noch wirksame Berechtigungen (Rolle und aktives Modul). Damit ist die bekannte Lücke aus Meilenstein 2 geschlossen: Schaltflächen deaktivierter Module werden nicht mehr angezeigt.
- Die Testumgebung legt zusätzlich die leere Datenbank `flowera_restore_test` an.

## 0.5.0 · Meilenstein 5 Instandhaltung (2026-12-06)

### Hinzugefügt
- Modul **Instandhaltung** (F11), Branche Energie, abhängig von «Anlagen»:
  - Aufträge mit Art (Inspektion, Wartung, Instandsetzung, Störung), Priorität, Fälligkeit, zuständiger Person
  - fortlaufende Nummer pro Mandant (`IH-000001`)
  - Statusablauf offen, geplant, in Arbeit, abgeschlossen, abgebrochen; Abschluss mit Ergebnis, Abbruch mit Begründung
  - Überfällig-Kennzeichen, Ansichten (nicht erledigt, überfällig, mir zugewiesen, erledigt), Suche nach Nummer, Titel und Anlage
- Kundenportal: Auftragsliste, Detail mit Statusaktionen, offene Aufträge auf der Anlagenseite, Erfassen direkt aus einer Anlage
- Dashboard: offene und überfällige Aufträge
- Migration `0006_maintenance`:
  - RLS und Grants nach Muster, kein Zugriff der Kontrollebene
  - zusammengesetzte Fremdschlüssel auf Anlage und Mitgliedschaften
  - Trigger für Statusablauf, Anfangsstatus und Unveränderlichkeit erledigter Aufträge
  - CHECK-Regeln für Abschluss und Bemerkung
  - Systemrollen additiv erweitert (Mitarbeit: lesen und bearbeiten, Lesezugriff: lesen)
- Anlagen mit Aufträgen sind nicht löschbar (409 `ASSET_HAS_ORDERS`)
- Synthetische Demoaufträge für Demo Energie AG
- ADR 0010, docs/Meilenstein_5.md
- Tests: 5 API-Tests, 2 Datenbanktests, 2 Browsertests

### Geändert
- Kein reales Modul ist mehr «geplant». Die Regel für geplante Module bleibt über Registry-Tests mit synthetischen Modulen abgedeckt.

## 0.4.0 · Meilenstein 4 Anlagenregister (2026-12-06)

### Hinzugefügt
- Modul **Anlagen** (F10), Branche Energie:
  - Anlagentypen (Unterwerk, Trafostation, Transformator, Schaltanlage, Leitung, Kabel, PV-Anlage, Speicher, Sonstige) und Status
  - Hierarchie bis 8 Ebenen, Umhängen ganzer Teilbäume, Löschschutz bei Unteranlagen
  - Standort mit Adresse und WGS84-Koordinaten (Komma oder Punkt als Dezimaltrennzeichen)
  - Hersteller, Modell, Seriennummer, Inbetriebnahme, Bemerkungen
- Kundenportal: Anlagenbaum, gefilterte Liste, Detail mit Pfad, Unteranlagen und Standort, Erfassen direkt unter einer Anlage
- Migration `0005_assets`:
  - RLS und Grants nach Muster, kein Zugriff der Kontrollebene
  - zusammengesetzter Fremdschlüssel gegen übergeordnete Anlagen aus fremden Mandanten
  - Trigger gegen Zyklen und zu tiefe Hierarchien (mit Sperre gegen parallele Änderungen)
  - CHECK-Regeln für Nummer, Koordinaten und Koordinatenpaar
  - Systemrollen additiv erweitert (Mitarbeit: lesen und erfassen, Lesezugriff: lesen)
- Synthetische Demo-Anlagen für Demo Energie AG
- ADR 0009 (Hierarchie und Standorte ohne PostGIS), docs/Meilenstein_4.md
- Tests: 6 API-Tests, 4 Datenbanktests, 2 Browsertests

### Geändert
- Die Energie-Vorlage aktiviert neu auch «Anlagen». Bestehende Mandanten erhalten das Modul nicht automatisch (ADR 0007)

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
