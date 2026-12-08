# Einrichtung der lokalen Entwicklungsumgebung

## Voraussetzungen

| Werkzeug | Version | Hinweis |
| --- | --- | --- |
| Windows 10/11 | – | `curl.exe`, `tar.exe`, `certutil` sind enthalten |
| Node.js | 24 LTS (getestet 24.23.0) | Wird von `flowera.cmd` portabel nach `.tools/node` geladen, falls nicht installiert |
| pnpm | 11.29.0 | Wird von `flowera.cmd` nach `.tools/pnpm-pkg` installiert |
| PostgreSQL | 18 | Standard: eingebettet über `embedded-postgres` (kein Docker nötig) |
| Microsoft Edge | aktuell | Nur für Browsertests |
| Docker Desktop | optional | Container-Test des Betriebs (`docker-compose.prod.yml`, siehe unten); braucht die Windows-Komponente «VM-Plattform» (`wsl --install --no-distribution` als Administrator, danach Neustart) |

Es wird nichts systemweit installiert. Werkzeuge, Paket-Cache und lokale Datenbankdateien liegen in `.tools/` (von Git ignoriert).

## Erster Start

```bat
flowera
```

Ablauf (`scripts/dev.mjs`):
1. `.env` aus `.env.example` erzeugen, mit zufälligen lokalen Datenbank-Passwörtern
2. PostgreSQL starten (eingebettet, `127.0.0.1:54329`, Daten in `.tools/pgdata`)
3. Datenbankrollen und Datenbank anlegen (`flowera_owner`, `flowera_app`, `flowera_platform`)
4. Prisma-Migrationen anwenden (inkl. Row Level Security)
5. API bauen und Demodaten laden (idempotent)
6. API mit Watch-Modus (`127.0.0.1:4000`) und Next.js Dev-Server (`localhost:3000`) starten

Beenden mit `Ctrl+C`; dabei wird auch die Datenbank gestoppt.

## Hinweis: Projektordner ausserhalb von OneDrive

Ursprünglich lag der Projektordner in OneDrive. Dabei traten Dateisperren auf (`EBUSY` in `node_modules` während der Synchronisation), und Zehntausende Dateien sowie die Datenbankdateien in `.tools/pgdata` wurden mit synchronisiert.

**Umgesetzt:** Die Arbeitskopie liegt seit Meilenstein 2 unter `C:\dev\flowera-platform` und wird mit Git versioniert (GitHub). Eine Kopie in OneDrive dient nur noch als Sicherung.

## Konfiguration (.env)

| Variable | Bedeutung |
| --- | --- |
| `DB_MODE` | `embedded` (Standard) oder `external` (z. B. Docker) |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | Verbindung, Standard `127.0.0.1:54329/flowera` |
| `DB_DATA_DIR` | Datenverzeichnis der eingebetteten Datenbank (Standard `.tools/pgdata`) |
| `DB_*_PASSWORD` | Lokale Passwörter, beim ersten Start zufällig erzeugt |
| `WEB_PORT`, `API_PORT` | Standard 3000 / 4000 |
| `FLOWERA_DEV_AUTH` | `enabled` aktiviert den lokalen Testmodus (nur mit `NODE_ENV=development`) |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | OIDC-Provider; alle drei oder keiner |

Die API liest ihre Konfiguration aus Umgebungsvariablen (siehe `apps/api/src/config.ts`) und startet nicht bei unsicheren Kombinationen. Fehlt `NODE_ENV`, gilt Produktion.

## OIDC anbinden

1. Beim Provider (z. B. Microsoft Entra ID, Keycloak, Zitadel) einen vertraulichen Client anlegen
2. Redirect URI: `<WEB_ORIGIN>/api/v1/auth/oidc/callback`, lokal `http://localhost:3000/api/v1/auth/oidc/callback`
3. Scopes: `openid email profile`; der Provider muss `email_verified` liefern
4. Werte in `.env` eintragen und `FLOWERA_DEV_AUTH=disabled` setzen
5. Benutzer werden in Flowera Studio angelegt. Bei der ersten Anmeldung wird die Identität über die bestätigte E-Mail verknüpft, danach über `issuer + subject`. Eine Selbstregistrierung gibt es nicht.

Der Ablauf (PKCE, state, nonce, Userinfo) ist mit einem lokal gestarteten OpenID Provider getestet (`apps/api/test/oidc.test.ts`). Ein echter Provider wurde noch nicht angebunden.

## Container (ADR 0014)

`docker-compose.yml` startet nur eine Entwicklungsdatenbank (`docker compose up -d db`, in `.env` `DB_MODE=external`).

`docker-compose.prod.yml` beschreibt den Betrieb: Datenbank, Migration, API und Web. Alle Passwörter und OIDC-Werte sind Pflicht:

```bash
docker compose -f docker-compose.prod.yml build
DB_SUPERUSER_PASSWORD=... DB_OWNER_PASSWORD=... DB_APP_PASSWORD=... DB_PLATFORM_PASSWORD=... \
WEB_ORIGIN=https://flowera.example.ch OIDC_ISSUER=... OIDC_CLIENT_ID=... OIDC_CLIENT_SECRET=... \
docker compose -f docker-compose.prod.yml up -d
```

Web ist nur auf `127.0.0.1:3000` erreichbar; davor gehört ein Reverse Proxy mit TLS. GitHub Actions baut die Images bei jedem Push (ohne Push in eine Registry). Ohne Docker prüft `flowera smoke:prod` dieselben Produktionsbündel.

**Lokaler Container-Test** neben dem Entwicklungsserver: eigener Projektname, Wegwerf-Passwörter in einer Datei ausserhalb des Repositorys und ein anderer Port über eine Zusatzdatei:

```yaml
# containertest.override.yml
services:
  web:
    ports: !override
      - '127.0.0.1:3300:3000'
```

```bash
docker compose -p flowera-containertest -f docker-compose.prod.yml -f containertest.override.yml --env-file containertest.env up -d --build
docker compose -p flowera-containertest -f docker-compose.prod.yml -f containertest.override.yml --env-file containertest.env down -v
```

Die Anmeldung ist so nicht möglich: Produktion verlangt HTTPS und einen echten OIDC-Anbieter. Geprüft werden Start, Migration, Gesundheit, Header, Weiterleitung und Härtung (siehe TESTING.md).

## Datenbankrollen ausserhalb der lokalen Entwicklung

Lokal legt `scripts/lib.mjs` die Rollen an. In anderen Umgebungen muss sie eine DBA anlegen:

```sql
CREATE ROLE flowera_owner LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '...';
CREATE ROLE flowera_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '...';
CREATE ROLE flowera_platform LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '...';
CREATE DATABASE flowera OWNER flowera_owner;
REVOKE ALL ON DATABASE flowera FROM PUBLIC;
GRANT CONNECT ON DATABASE flowera TO flowera_app, flowera_platform;
-- in der Datenbank flowera:
ALTER SCHEMA public OWNER TO flowera_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO flowera_app, flowera_platform;
```

Migrationen: `DATABASE_OWNER_URL=... pnpm --filter @flowera/api exec prisma migrate deploy`.
Laufzeit: `DATABASE_APP_URL` (flowera_app) und `DATABASE_PLATFORM_URL` (flowera_platform).

## Fehlerbehebung

| Problem | Lösung |
| --- | --- |
| `EBUSY: resource busy or locked` | OneDrive synchronisiert gerade. Befehl wiederholen oder Projekt aus OneDrive verschieben |
| Port 3000/4000/54329 belegt | Andere Instanz beenden oder Ports in `.env` ändern |
| `Another next dev server is already running` | Bestehende `flowera`-Instanz beenden |
| POST-Anfragen liefern `CSRF_REJECTED` | Anwendung über `http://localhost:3000` öffnen |
| Datenbank zurücksetzen | `flowera db:reset --ja` (löscht alle lokalen Daten) |
| Datenbank sichern | `flowera db:backup` (Ordner `.backups/`, nicht einchecken) |
| Sicherung wiederherstellen | `flowera db:restore <ordner> --ja`, in eine neue Datenbank; anschauen mit `DB_NAME=<name> pnpm dev` |
