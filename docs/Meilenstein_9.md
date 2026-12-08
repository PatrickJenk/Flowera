# Meilenstein 9 | Container-Images (ohne Installation, ohne Kosten)

## Plan
1. Next.js als `standalone`, Weiterleitung `/api` zur Laufzeit statt beim Build
2. Dockerfile mit den Zielen `api`, `migrate` und `web`; `.dockerignore`
3. `docker-compose.prod.yml` mit Datenbank-Init, Migration, gehärteten Containern
4. `pnpm smoke:prod`: Produktionsbündel lokal ohne Docker starten und prüfen
5. CI: Smoke-Test und Image-Build ohne Push
6. Tests, Dokumentation, Commit und Push

## Annahmen
- Auf dem Entwicklungsrechner wird nichts installiert (Entscheid des Auftraggebers). Die Images baut GitHub Actions.
- Es wird keine Registry und kein Hosting verwendet (keine Kosten).

## Dateien
`Dockerfile`, `.dockerignore`, `docker-compose.prod.yml`, `deploy/postgres-init/10-flowera-roles.sh`, `apps/web/next.config.ts`, `apps/web/src/proxy.ts`, `scripts/prod-smoke.mjs`, `.github/workflows/ci.yml`, `package.json` (Skript `smoke:prod`, Felder `files`), `eslint.config.mjs`, ADR 0014

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| C1 | API-Bündel enthält nur Produktionsabhängigkeiten und startet (Smoke-Test). |
| C2 | Migration aus dem Bündel läuft gegen eine frische Datenbank, Seed funktioniert. |
| C3 | Web-Standalone startet im Produktionsmodus, leitet `/api` zur Laufzeit weiter, liefert statische Dateien und Sicherheitsheader. |
| C4 | Anmeldung, Dashboard, Aufgaben und Wartungspläne funktionieren über das Bündel; fremder Mandant 403. |
| C5 | Die API startet im Produktionsmodus ohne OIDC nicht (fail closed). |
| C6 | CI baut die drei Images ohne Push; sie laufen nicht als root. |
| Q | Lint, Typecheck, Tests, Build, E2E und Smoke-Test laufen. Die Ergebnisse stehen in TESTING.md. |

## Ergebnis
C1 bis C5 und Q lokal erfüllt (siehe TESTING.md). C6 läuft nach dem Push auf GitHub Actions und ist noch nicht geprüft.
