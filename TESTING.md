# Tests

## Befehle

| Befehl | Inhalt |
| --- | --- |
| `pnpm test` | Unit- und Integrationstests (Vitest). Erstellt jeweils die Datenbank `flowera_test` neu und wendet die Migrationen an |
| `pnpm test:e2e` | Browsertests (Playwright, Microsoft Edge) gegen eine frische Datenbank `flowera_e2e`, Ports 3100/4100, inkl. axe WCAG 2.1 AA |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | Statische Prüfungen und Produktions-Build |
| `pnpm smoke:prod` | Produktionsbündel (wie im Dockerfile) bauen und lokal prüfen: Header und CSP, `/api`-Weiterleitung, Anmeldung, Dashboard, Aufgaben und Pläne mit Mandantentrennung, statische Dateien, API ohne OIDC startet nicht |

Tests verwenden ausschliesslich synthetische Daten.

## Testsuiten

| Datei | Tests | Inhalt |
| --- | --- | --- |
| `packages/module-registry/src/registry.test.ts` | 15 | Zyklen, unbekannte/geplante Abhängigkeiten, Aktivieren/Deaktivieren, Vorlagen = `docs/Branchenvorlagen.json`, Navigation |
| `packages/contracts/src/contracts.test.ts` | 12 | Validierung, Normalisierung, Kontrastprüfung der Markenfarbe, Projektlaufzeit, Dauer-Eingabe («1:30», «1,5», «90m»), Zeitgrenzen; Wartungstermine (Monatsende, Schaltjahr, Wochen), nächste Fälligkeit, Intervall- und Vorlaufprüfung; Buchungsziel Projekt oder Auftrag; CSV-Leser (Semikolon, Komma, Anführungszeichen, BOM, Zeilennummern), Typ, Status und Datum aus dem Import |
| `apps/api/test/config.test.ts` | 6 | Fail-closed-Konfiguration (Testmodus nie in Produktion, OIDC/HTTPS Pflicht) |
| `apps/api/test/rls.test.ts` | 29 | SQL-Ebene: Rollenattribute, RLS auf allen Tabellen, kein Zugriff ohne Kontext, Schreibversuche in fremde Mandanten, Cross-Tenant-Fremdschlüssel, Spalten-Grants, unveränderliches Audit, Kontext-Reset bei gepoolter Verbindung (auch nach Fehler), Kontrollebene ohne Fachdaten; Projekte und Zeiten: Isolation, Cross-Tenant-Kunde/Projekt/Person, Dauer, Vier Augen, Unveränderlichkeit freigegebener Zeiten (auch für Eigentümerrolle), Laufzeit; Konfigurationsversionen unveränderlich und für Datenebene unsichtbar; Dateien nur des eigenen Mandanten, Typ- und Grössenregeln; Anlagen: Isolation, fremde übergeordnete Anlage (Fremdschlüssel), Zyklen und Tiefe per Trigger (auch Eigentümerrolle), Koordinaten- und Nummernregeln; Instandhaltung: Isolation, fremde Anlage und Person (Fremdschlüssel), Anfangsstatus, Statusablauf, Abschlussangaben, Unveränderlichkeit und Löschschutz erledigter Aufträge (auch Eigentümerrolle); Aufgaben: Isolation, fremdes Projekt und fremde Person (Fremdschlüssel), Abschlussangaben (CHECK); Wartungspläne: Isolation, Intervallprüfung, fremder Plan (Fremdschlüssel), ein offener Auftrag pro Plan (Teilindex), Planbezug unveränderlich, Löschschutz; Zeit auf Aufträgen: genau ein Ziel, fremder Auftrag (Fremdschlüssel), Löschschutz |
| `apps/api/test/api-config.test.ts` | 7 | Ausgangsversion, Vorschau mit Unterschieden und Problemen, Veröffentlichen mit optimistischer Sperre, Einzeländerungen versioniert (Status nicht), Rücksetzen mit Datenerhalt, Logo-Prüfung (SVG, Signatur, Grösse), Logo nur für Mitglieder, fremde Logos abgewiesen |
| `apps/api/test/api-projects-time.test.ts` | 13 | Projekt-CRUD mit Kunde, fremder Kunde 422, Nummer eindeutig pro Mandant, Laufzeit, Löschschutz, Abschluss mit offenen Einreichungen, Rollenrechte; Zeit erfassen mit Validierung (Projektstatus, fremdes Projekt, Zukunft, Tageslimit), parallele Buchungen, Einreichen/Zurückweisen/Korrigieren/Freigeben, Selbstfreigabe, fremde Einträge, Dashboard, Modulabhängigkeiten |
| `apps/api/test/api-assets.test.ts` | 6 | Baum in Hierarchiereihenfolge, Detail mit Pfad, Suche und Filter; Erfassen und Umhängen mit Audit; Zyklus, fremde und unbekannte übergeordnete Anlage 422; Tiefe 8 auch beim Umhängen von Teilbäumen; Nummer eindeutig, Koordinaten, Löschschutz; Rollen und Modulsperre |
| `apps/api/test/api-maintenance.test.ts` | 5 | Demoaufträge mit Überfällig, Filter und Sortierung, Suche nach Nummer, Dashboard; fortlaufende Nummer, Statusablauf mit Audit (von, nach), Abschluss mit Ergebnis, Unveränderlichkeit; fremde Anlage, Person und Aufträge; Löschen nur offen, Anlage mit Aufträgen geschützt; Rollen und Modulsperre |
| `apps/api/test/backup.test.ts` | 3 | Sicherung und Wiederherstellung aller Tabellen mit identischen Zeilen und Prüfsummen (inkl. Datei und erledigtem Auftrag); RLS und Trigger in der wiederhergestellten Datenbank; kein Überschreiben, beschädigte Sicherung erkannt |
| `apps/api/test/api-maintenance-plans.test.ts` | 5 | Demopläne, Erzeugung fälliger Pläne mit Nummer, Planbezug, Person und Audit, kein zweiter Lauf; sofort erzeugen, kein zweiter offener Auftrag, nächster Termin nach Abschluss, pausierter Plan; verpasste Termine übersprungen (Audit), neuer Rhythmus; fremde Anlage, Validierung, Rollen, Löschschutz für Pläne und Anlagen, Modulsperre; Hintergrundjob nur für Mandanten mit aktivem Modul, Audit ohne Person |
| `apps/api/test/api-asset-import.test.ts` | 3 | Prüfen ohne Speichern, Import mit Hierarchie in beliebiger Reihenfolge, Anführungszeichen, Koordinaten, Datum, Audit; Fehler pro Zeile (Typ, Status, Datum, Koordinate, doppelte und vergebene Nummer, unbekannte und fremde übergeordnete Anlage, Zyklus, fehlende Nummer) ohne Speichern; Kopfzeile, Tiefe 8, Rechte, CSRF, Validierung, Modulsperre |
| `apps/api/test/api-search.test.ts` | 4 | Treffer in Anlagen, Aufträgen und Kontakten, Auftragsnummer, keine Treffer aus anderen Mandanten; höchstens 5 Treffer mit Total; nur Bereiche mit aktivem Modul und Leserecht, fremder Mandant 403; Mindestlänge, Höchstlänge, Anmeldung; `%`, `_` und `\` als Text in Suche und allen Listen |
| `apps/api/test/api-time-orders.test.ts` | 3 | Zeit auf Auftrag erfassen, einreichen, freigeben, Summen am Auftrag (inkl. Demodaten), Audit; genau ein Ziel, unbekannter und abgebrochener Auftrag, abgeschlossener Auftrag buchbar, Einreichen auf abgebrochenen Auftrag gesperrt, Zielwechsel; Löschschutz, CSV-Spalten, Modulsperre |
| `apps/api/test/api-tasks.test.ts` | 4 | Demoaufgaben mit Filtern (aktiv, überfällig, erledigt, Projekt, Suche, mir zugewiesen), Sortierung ohne Fälligkeit am Schluss, Dashboard; Erfassen, Erledigen, Wiedereröffnen, Ändern mit Audit; fremdes Projekt, fremde Person und fremde Aufgaben; Rollen, Projekt-Löschschutz, Modulsperre |
| `apps/api/test/api-exports.test.ts` | 4 | CSV-Format und Formel-Schutz; Zeitexport mit Headern, nur eigene Zeiten, Audit; Rechte für alle Personen und Zeitraumgrenzen; Auftragsexport gefiltert, fremder Mandant gesperrt |
| `apps/api/test/api-isolation.test.ts` | 19 | 401/403, identische Antwort für fremde/unbekannte Mandanten, fremde IDs lesen/ändern/löschen, Cross-Tenant-Referenz, Suche, Studio ohne Kundendaten, Rollen je Mandant, CSRF, Logout-Widerruf, Validierung, Audit, Rate Limit |
| `apps/api/test/api-admin.test.ts` | 9 | Mandant aus Vorlage inkl. Audit, Modulsperre in API/Navigation mit Datenerhalt, Abhängigkeiten, Mandantensperre, Branding-Kontrast, Rechteausweitung, Systemrollen |
| `apps/api/test/oidc.test.ts` | 8 | Vollständiger OIDC-Flow gegen lokalen OpenID Provider, keine Selbstregistrierung, unbestätigte E-Mail, ungültiger State, Anbieter nicht erreichbar, Testmodus deaktiviert, MFA-Pflicht (`amr`) für Plattform-Admins, konfigurierbarer E-Mail-Claim (`xms_edov`) |
| `tests/e2e/projects-time.spec.ts` | 3 | Projekt erfassen mit Validierung, Zeit buchen und einreichen, Freigabe und Zurückweisung durch andere Person, Korrektur, Lesezugriff ohne Zeiterfassung; axe-Prüfung |
| `tests/e2e/anlagen-import.spec.ts` | 2 | Import-Seite mit Vorlage, fehlerhafte Datei mit Fehler pro Zeile ohne Import, korrigierte Datei prüfen und importieren, Anlage mit Pfad; Lesende ohne Import; axe-Prüfung |
| `tests/e2e/assets.spec.ts` | 2 | Anlagenbaum, Unteranlage mit Koordinatenprüfung erfassen, Pfad, Umhängen ohne eigenen Teilbaum, Lesezugriff ohne Bearbeitung; axe-Prüfung |
| `tests/e2e/maintenance.spec.ts` | 3 | Überfällig-Kennzeichen, Auftrag aus der Anlage erfassen, Validierung, Arbeit beginnen, Abschluss mit Pflicht-Ergebnis, erledigter Auftrag ohne Bearbeitung, Lesezugriff ohne Aktionen, CSV-Download von Aufträgen und Zeiten; axe-Prüfung |
| `tests/e2e/wartungsplaene.spec.ts` | 2 | Planliste mit pausiertem Plan, «Fällige Pläne jetzt prüfen», Plan erfassen mit Validierung, «Auftrag jetzt erzeugen», Auftrag zeigt Plan, Plan pausieren, Lesezugriff ohne Aktionen; axe-Prüfung |
| `tests/e2e/tasks.spec.ts` | 2 | Dashboard-Kachel, Ansicht «Meine», Schnellaktion «Erledigt», Erfassen mit Validierung und Projekt, Statuswechsel, Projektkarte, Lesezugriff ohne Aktionen; axe-Prüfung |
| `tests/e2e/zeit-auftraege.spec.ts` | 2 | «Zeit buchen» am Auftrag, Vorauswahl des Auftrags, Erfassen, Zielspalte, Umschalten auf Projekt, Summen am Auftrag, Lesezugriff ohne Buchung; axe-Prüfung |
| `tests/e2e/suche.spec.ts` | 1 | Suchfeld in der Navigation, Ergebnisse nach Bereich, Treffer öffnen, Auftragsnummer, leere Suche; axe-Prüfung |
| `tests/e2e/platform.spec.ts` | 9 | Login, Dashboard, Kontakte (Validierung, Erfassen, Suche), fremder Mandant per URL, Lesezugriff, Studio (Mandant erstellen, Modul sperren/aktivieren), Rollen, Benutzer, Audit, mobile Navigation; axe-Prüfung auf allen Hauptseiten |

## Ergebnisse (Meilenstein 12, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 18 Dateien, **152/152 bestanden** |
| `pnpm build` | bestanden (inkl. Seite `/suche`) |
| `pnpm test:e2e` | 25/26 im Gesamtlauf; der fehlgeschlagene Suchtest nach der Korrektur einzeln **1/1 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |

Vor dem letzten Lauf schlugen Prüfungen fehl:
- Der Platzhaltertest zeigte, dass `%` und `_` in allen Listensuchen als Platzhalter wirkten. Behoben mit `containsText`; der Test prüft jetzt auch, dass Namen mit `%`, `_` und `\` exakt gefunden werden.
- Eine erste Fassung des Helfers war beim Schreiben über die Shell verfälscht (Backslashes) und ersetzte die Zeichen durch Text. Der verschärfte Test hätte das erkannt; die Datei wurde korrigiert.
- Im Suchergebnis standen Nummer und Titel ohne Leerzeichen im Linktext («TS-102Trafostation …»), auch für Screenreader. Ein Leerzeichen wurde ergänzt.

## Ergebnisse (Meilenstein 11, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 17 Dateien, **148/148 bestanden** |
| `pnpm build` | bestanden (inkl. Seite `/anlagen/import`) |
| `pnpm test:e2e` | **25/25 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit --prod` | keine bekannten Schwachstellen |

Vor dem letzten Lauf schlugen Prüfungen fehl:
- Eine leere Anlagennummer ergab zwei Meldungen (Pflichtfeld und Format). Der Import zeigt jetzt pro Feld nur die erste Meldung.
- Der API-Test erwartete Audit-Metadaten in der Liste; diese gibt die API bewusst nicht aus. Der Test prüft jetzt Aktion und Ergebnis.
- Der Browsertest suchte den Namen der übergeordneten Anlage im Pfad; der Pfad zeigt Nummern. Der Test wurde angepasst.

## Container-Test (2026-12-08, Docker Desktop 29.10.1, Compose 5.8.1, lokal)

`docker-compose.prod.yml` mit Wegwerf-Passwörtern, Platzhalter-OIDC und Port 3300 (SETUP.md):

| Prüfung | Ergebnis |
| --- | --- |
| Pflichtwerte fehlen | Compose verweigert den Start (alle Passwörter, `WEB_ORIGIN`, OIDC) |
| Build `api`, `migrate`, `web` | bestanden (API 515 MB, Web 386 MB, Migration 926 MB) |
| Start | Datenbank mit Rollen-Init, Migration `0001` bis `0009` angewendet, API und Web «healthy» |
| Web `/login` | 200, CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy |
| API über Web (`/api/v1/health`, `/auth/me`) | 200 bzw. 401 |
| Testmodus | `/auth/options` liefert `devLogin: null`, `dev-login` antwortet 404 |
| Härtung | API und Web als UID 1000, Dateisystem schreibgeschützt, alle Capabilities entfernt; nur Web veröffentlicht, nur auf 127.0.0.1 |
| Neustart mit bestehendem Volume | Migration «No pending migrations», API und Web wieder «healthy» |
| OIDC-Anbieter nicht erreichbar | zuerst **Fehler 500** (Befund). Behoben: Weiterleitung zu `/login?fehler=nicht-erreichbar` mit Hinweis; neuer OIDC-Test, im Container erneut geprüft |

Nicht geprüft: TLS-Proxy, Anmeldung mit echtem Entra ID, Zielhosting.

## Ergebnisse (Meilenstein 10, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 16 Dateien, **142/142 bestanden** |
| `pnpm build` | bestanden |
| `pnpm test:e2e` | **23/23 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm smoke:prod` | **7/7 Prüfungen bestanden** (inkl. Migration `0009`) |
| `pnpm audit --prod` | keine bekannten Schwachstellen |

Vor dem letzten Lauf schlugen Prüfungen fehl:
- ESLint meldete ein unsichtbares BOM-Zeichen in einem regulären Ausdruck des neuen API-Tests. Es wird jetzt per Zeichencode entfernt.
- Der erste Smoke-Lauf blieb hängen: Ein verwaister `postgres.exe` des gestoppten Entwicklungsservers belegte Port 54329, ohne zu antworten. Nach dem Beenden des Prozesses lief der Test durch.

## Ergebnisse (Meilenstein 9, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 15 Dateien, **137/137 bestanden** |
| `pnpm build` | bestanden (Web als `standalone`) |
| `pnpm test:e2e` | **21/21 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm smoke:prod` | **7/7 Prüfungen bestanden** |
| `pnpm audit --prod` | keine bekannten Schwachstellen |
| GitHub Actions (`cfa999f`) | **bestanden**: Prüfungen, Tests, Build, Smoke-Test, E2E (Chromium) und Build der Images `api`, `migrate`, `web` (nicht root) |

Vor dem letzten Lauf schlugen Prüfungen fehl:
- Kopiertes Standalone-Verzeichnis fand `@swc/helpers` nicht (pnpm-Verknüpfungen unter Windows sind absolut). Der Smoke-Test startet es jetzt an Ort und Stelle; das Dockerfile nutzt den hoisted Linker.
- CI scheiterte unter Linux bei `pnpm install` (`ERR_PNPM_IGNORED_BUILDS`), weil nur das Windows-Build-Skript von `embedded-postgres` freigegeben war. Die Linux-Varianten sind jetzt in `pnpm-workspace.yaml` freigegeben; lokal mit Linux-Architektur nachgestellt.
- ESLint kannte `fetch` und `setTimeout` in `scripts/` nicht. Die Globals wurden ergänzt.

## Ergebnisse (Meilenstein 8, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 15 Dateien, **137/137 bestanden** |
| `pnpm build` | bestanden (inkl. Seiten `/instandhaltung/plaene`, `/plaene/neu`, `/plaene/[id]`) |
| `pnpm test:e2e` | **21/21 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit --prod` | keine bekannten Schwachstellen |

Vor dem letzten Lauf schlugen Prüfungen fehl:
- Der Sicherungstest erwartete den Namen der letzten Migration fest. Er liest ihn jetzt aus dem Migrationsordner.
- Ein RLS-Test erwartete beim Löschen eines Plans mit Aufträgen den Fehlercode 23503. PostgreSQL meldet bei `ON DELETE RESTRICT` korrekt 23001. Die Erwartung wurde angepasst.
- Im E2E-Modus ist der Hintergrundjob ausgeschaltet, damit Auftragsnummern in den Tests feststehen. Der neue Browsertest löst die Erzeugung per Schaltfläche aus.

## Ergebnisse (Meilenstein 7, 2026-12-08, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 14 Dateien, **127/127 bestanden** |
| `pnpm build` | bestanden (inkl. Seiten `/aufgaben`, `/aufgaben/neu`, `/aufgaben/[id]`) |
| `pnpm test:e2e` | **19/19 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit --prod` | keine bekannten Schwachstellen |

Vor dem letzten Lauf schlugen Prüfungen fehl, die feste Modullisten erwarteten:
- Vorlagen, Navigation, Rollenrechte, Konfigurationsvorschau und Sicherungsmanifest enthalten jetzt zusätzlich «Aufgaben». Die Erwartungen wurden angepasst.
- Die Tests zum Deaktivieren von «Projekte» schalten nun zuerst «Aufgaben» aus, weil Aufgaben von Projekten abhängen. Im Studio-Browsertest wurde das Veröffentlichen deshalb zu Recht verhindert.
- Ein neuer API-Test erwartete die Feldnamen im Audit in fester Reihenfolge. Er vergleicht jetzt sortiert.

## Ergebnisse (Meilenstein 6, 2026-12-07, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 13 Dateien, **121/121 bestanden** |
| `pnpm build` | bestanden |
| `pnpm test:e2e` | **17/17 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |
| `db:backup` / `db:restore` manuell | 14 Tabellen, 64 Zeilen gesichert und in eine neue Datenbank wiederhergestellt, alle Prüfsummen gleich, Protokoll geschrieben |

Fehler im ersten vollständigen E2E-Lauf (behoben):
- Die Zeiterfassungsseite meldete bei deaktiviertem Modul nur «Kein Zugriff». Grund war die neue Filterung der Rechte.
- Der Studio-Test brach deshalb ab, bevor er das Modul wieder einschaltete. Ein Folgetest schlug fehl.
- Die Seiten melden jetzt «Modul nicht aktiviert».

Im Webserver-Log erscheint vereinzelt «The destination stream errored while writing data». Die Meldung entsteht, wenn der Browser während einer Seitenübertragung weiternavigiert. Kein Test schlägt dadurch fehl.

## Ergebnisse (Meilenstein 5, 2026-12-06, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 11 Dateien, **114/114 bestanden** |
| `pnpm build` | bestanden (inkl. Seiten `/instandhaltung`, `/instandhaltung/neu`, `/instandhaltung/[id]`) |
| `pnpm test:e2e` | **16/16 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |

Vor dem letzten Lauf schlugen zwei Prüfungen im neuen Browsertest fehl:
- Ein Linktext war mehrdeutig, weil die Dashboard-Kachel das Wort «Instandhaltung» enthält. Der Test wurde korrigiert.
- Die native Browservalidierung verhinderte die serverseitige Fehlermeldung beim Abschliessen ohne Ergebnis. Das Formular erhielt `noValidate`, wie die übrigen Formulare.

## Ergebnisse (Meilenstein 4, 2026-12-06, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 10 Dateien, **107/107 bestanden** |
| `pnpm build` | bestanden (inkl. Seiten `/anlagen`, `/anlagen/neu`, `/anlagen/[id]`) |
| `pnpm test:e2e` | **14/14 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |

Im ersten E2E-Lauf schlugen zwei Prüfungen im neuen Test fehl. Ursache war der Test selbst: Er füllte das Formular, bevor die Seite gewechselt hatte, und erwartete ein Komma als Dezimaltrennzeichen statt des in de-CH üblichen Punkts. Nach der Korrektur des Tests liefen alle Prüfungen durch.

## Ergebnisse (Meilenstein 3, 2026-12-06, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 9 Dateien, **97/97 bestanden** |
| `pnpm build` | bestanden |
| `pnpm test:e2e` | **12/12 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |

Nicht geprüft: Anmeldung gegen einen echten Entra Mandanten (kein Zugang). Die Claims `xms_edov` und `amr` sind laut docs/ENTRA_ID.md vor dem Pilot zu bestätigen.

## Ergebnisse (Meilenstein 2, 2026-12-06, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet, `C:\dev\flowera-platform`)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 8 Dateien, **85/85 bestanden** |
| `pnpm build` | bestanden (inkl. Seiten `/projekte`, `/zeiterfassung`) |
| `pnpm test:e2e` | **11/11 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |

Durch Tests gefundene und behobene Fehler:
- Bestehende Tests deckten erwartete Auswirkungen auf:
  - Kontakte lassen sich nicht mehr deaktivieren, solange Projekte aktiv sind.
  - Eine eigene Rolle ohne `projects.read` darf Lesezugriff-Mitglieder nicht mehr verwalten (Schutz gegen Rechteausweitung).
  - Die Tests wurden angepasst, das Verhalten ist korrekt.
- Lokale Datenbank:
  - Eine nach einem E2E-Lauf verwaiste PostgreSQL Instanz blockierte den Port.
  - Behoben mit `globalTeardown` (pg_ctl) und automatischer Erkennung einer hängenden eigenen Instanz.
- `logging_collector=on` liess den Start der eingebetteten Datenbank hängen. Die Einstellung wurde entfernt.

## Ergebnisse (Meilenstein 1, 2026-12-05, Windows 11, Node 24.23.0, PostgreSQL 18.x eingebettet)

| Prüfung | Ergebnis |
| --- | --- |
| `pnpm lint` | bestanden (0 Fehler, 0 Warnungen) |
| `pnpm typecheck` | bestanden |
| `pnpm test` | 7 Dateien, **68/68 bestanden** |
| `pnpm build` | bestanden (API tsc, Next.js 16 Produktions-Build) |
| `pnpm test:e2e` | **8/8 bestanden** (Microsoft Edge), axe ohne WCAG-2.1-AA-Verstösse |
| `pnpm audit` | keine bekannten Schwachstellen |

Während der Entwicklung durch Tests gefundene und behobene Fehler:
- Userinfo-Abruf fehlte. Konforme Provider liefern `email` nicht zwingend im ID-Token (`oidc.test.ts`)
- `pg_advisory_xact_lock` über `$queryRaw` (Rückgabetyp `void`) führte zu Fehler 500 (`api-admin.test.ts`)
- Pflichtfeld-Stern war Teil des zugänglichen Namens von Eingabefeldern (E2E)

Nicht ausgeführt: CI-Workflow (kein Remote), Docker Compose (Docker nicht installiert), Restore-Test, Lasttests, Penetrationstest.
