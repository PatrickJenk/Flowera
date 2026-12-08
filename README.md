# Flowera Platform

Modulare, mandantenfähige ERP Plattform für Schweizer KMU. *Software that grows with you.*

Stand: **Meilenstein 10 (Zeit auf Instandhaltungsaufträge)**, lokal lauffähig. Nicht für den Produktivbetrieb freigegeben (siehe [SECURITY.md](SECURITY.md)).

## Schnellstart (Windows)

```bat
flowera
```

Das Skript `flowera.cmd` richtet beim ersten Aufruf alles im Projektordner ein (portables Node.js 24 mit Prüfsummenprüfung, pnpm, Abhängigkeiten, lokale PostgreSQL 18) und startet danach Datenbank, API und Web.

Danach im Browser: **http://localhost:3000**. Bitte genau diese Adresse verwenden, nicht 127.0.0.1, sonst greift der CSRF-Schutz.

Mit bereits installiertem Node.js 24 und pnpm geht es auch so: `pnpm install` und `pnpm dev`. Details stehen in [SETUP.md](SETUP.md).

## Demo-Zugänge (synthetische Daten, lokaler Testmodus)

| Person | Zugang |
| --- | --- |
| Studio Admin (Demo) | Flowera Studio, kein Zugriff auf Kundendaten |
| Anna Keller (Demo) | Demo Energie AG, Administration |
| Marco Brunner (Demo) | Demo Energie AG, Mitarbeit |
| Lea Graf (Demo) | Demo Energie AG, Lesezugriff |
| Ivo Meier (Demo) | Demo Ingenieure GmbH, Administration |
| Sara Huber (Demo) | Demo Ingenieure GmbH, Mitarbeit |
| Nora Berger (Demo) | Beide Mandanten mit unterschiedlichen Rollen |

Der Testmodus (Anmeldung ohne Passwort) ist nur mit `NODE_ENV=development` und `FLOWERA_DEV_AUTH=enabled` aktiv. In allen anderen Fällen startet die API nicht. Für den Echtbetrieb ist OIDC vorgesehen.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `flowera` bzw. `pnpm dev` | Datenbank, Migrationen, Demodaten, API (:4000) und Web (:3000) starten |
| `flowera lint` | ESLint (inkl. jsx-a11y) und Prettier |
| `flowera typecheck` | TypeScript strict für alle Pakete und Tests |
| `flowera test` | Unit- und Integrationstests gegen frische Test-Datenbank |
| `flowera test:e2e` | Browsertests (Microsoft Edge) inkl. WCAG-Prüfung |
| `flowera build` | Produktions-Build von API und Web |
| `flowera db:reset --ja` | Lokale Datenbank löschen und neu aufbauen |
| `flowera db:backup` | Lokale Datenbank nach `.backups/` sichern (enthält Personendaten, nicht weitergeben) |
| `flowera db:restore <ordner> --ja` | Sicherung in eine neue Datenbank wiederherstellen und prüfen (`--ersetzen` überschreibt die Entwicklungsdatenbank) |
| `flowera smoke:prod` | Produktionsbündel von API und Web bauen und lokal ohne Docker prüfen (ADR 0014) |

API-Dokumentation (OpenAPI) während der Entwicklung: http://127.0.0.1:4000/api/docs

## Struktur

```
apps/api                 NestJS API (REST /api/v1), Prisma, Migrationen mit RLS
apps/web                 Next.js: Kundenportal (/t/<mandant>) und Flowera Studio (/studio)
packages/contracts       Gemeinsame, mit Zod validierte API-Verträge
packages/module-registry Modul-Manifeste, Abhängigkeiten, Branchenvorlagen
packages/ui              Design Tokens und UI-Komponenten
scripts                  Lokale Start-, Test- und Datenbankskripte
tests/e2e                Playwright Browsertests
docs                     Konzepte, ADRs (docs/adr), Backlog
```

## Dokumentation

[ARCHITECTURE](ARCHITECTURE.md) · [SETUP](SETUP.md) · [SECURITY](SECURITY.md) · [TESTING](TESTING.md) · [API](API_DOCUMENTATION.md) · [DECISIONS](DECISIONS.md) · [ROADMAP](ROADMAP.md) · [BACKLOG](BACKLOG.md) · [STATUS](DEVELOPMENT_STATUS.md) · [CHANGELOG](CHANGELOG.md) · [Entra ID](docs/ENTRA_ID.md)
