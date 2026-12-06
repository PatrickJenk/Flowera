# Tests

## Befehle

| Befehl | Inhalt |
| --- | --- |
| `pnpm test` | Unit- und Integrationstests (Vitest). Erstellt jeweils die Datenbank `flowera_test` neu und wendet die Migrationen an |
| `pnpm test:e2e` | Browsertests (Playwright, Microsoft Edge) gegen eine frische Datenbank `flowera_e2e`, Ports 3100/4100, inkl. axe WCAG 2.1 AA |
| `pnpm lint` / `pnpm typecheck` / `pnpm build` | Statische Prüfungen und Produktions-Build |

Tests verwenden ausschliesslich synthetische Daten.

## Testsuiten

| Datei | Tests | Inhalt |
| --- | --- | --- |
| `packages/module-registry/src/registry.test.ts` | 14 | Zyklen, unbekannte/geplante Abhängigkeiten, Aktivieren/Deaktivieren, Vorlagen = `docs/Branchenvorlagen.json`, Navigation |
| `packages/contracts/src/contracts.test.ts` | 3 | Validierung, Normalisierung, Kontrastprüfung der Markenfarbe |
| `apps/api/test/config.test.ts` | 6 | Fail-closed-Konfiguration (Testmodus nie in Produktion, OIDC/HTTPS Pflicht) |
| `apps/api/test/rls.test.ts` | 12 | SQL-Ebene: Rollenattribute, RLS auf allen Tabellen, kein Zugriff ohne Kontext, Schreibversuche in fremde Mandanten, Cross-Tenant-Fremdschlüssel, Spalten-Grants, unveränderliches Audit, Kontext-Reset bei gepoolter Verbindung (auch nach Fehler), Kontrollebene ohne Fachdaten |
| `apps/api/test/api-isolation.test.ts` | 19 | 401/403, identische Antwort für fremde/unbekannte Mandanten, fremde IDs lesen/ändern/löschen, Cross-Tenant-Referenz, Suche, Studio ohne Kundendaten, Rollen je Mandant, CSRF, Logout-Widerruf, Validierung, Audit, Rate Limit |
| `apps/api/test/api-admin.test.ts` | 9 | Mandant aus Vorlage inkl. Audit, Modulsperre in API/Navigation mit Datenerhalt, Abhängigkeiten, Mandantensperre, Branding-Kontrast, Rechteausweitung, Systemrollen |
| `apps/api/test/oidc.test.ts` | 5 | Vollständiger OIDC-Flow gegen lokalen OpenID Provider, keine Selbstregistrierung, unbestätigte E-Mail, ungültiger State, Testmodus deaktiviert |
| `tests/e2e/platform.spec.ts` | 8 | Login, Dashboard, Kontakte (Validierung, Erfassen, Suche), fremder Mandant per URL, Lesezugriff, Studio (Mandant erstellen, Modul sperren/aktivieren), Rollen, Benutzer, Audit, mobile Navigation; axe-Prüfung auf allen Hauptseiten |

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
