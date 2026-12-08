# ADR 0014 | Container-Images, Laufzeit-Weiterleitung und Produktions-Smoke-Test

Status: angenommen (Meilenstein 9, 2026-12-08)

## Kontext
Für den späteren Betrieb in der Schweiz braucht es lauffähige Images für API und Web sowie einen Migrationsschritt. Auf dem Entwicklungsrechner sind Docker, Podman und WSL nicht installiert. Der Auftraggeber hat entschieden, nichts systemweit zu installieren und keine Kosten zu verursachen.

## Entscheidungen
1. **Ein Dockerfile mit drei Zielen** (`api`, `migrate`, `web`):
   - Basis `node:24.23.0-bookworm-slim`, pnpm in fester Version, `pnpm install --frozen-lockfile` mit hoisted Linker
   - API und Migration als `pnpm deploy --prod`-Bündel, Web als Next.js `output: 'standalone'`
   - Laufzeit als Benutzer `node`, Healthchecks, keine Build-Werkzeuge im Laufzeit-Image
2. **Migration als eigener Schritt**: Das Image `migrate` führt `prisma migrate deploy` mit der Eigentümerrolle aus. API und Web erhalten nur die Laufzeitrollen (`flowera_app`, `flowera_platform`).
3. **Laufzeit-Weiterleitung `/api`**: Die Next.js-Rewrites wurden beim Build festgelegt. Sie sind durch `apps/web/src/proxy.ts` ersetzt, das `/api/*` zur Laufzeit an `API_INTERNAL_URL` weiterleitet. Ein Image gilt so für jede Umgebung. Ziel-Host und Protokoll kommen ausschliesslich aus der Konfiguration, nie aus der Anfrage.
4. **`docker-compose.prod.yml`**:
   - Dienste `db`, `migrate`, `api`, `web`; alle Passwörter und OIDC-Werte sind Pflicht (Start bricht sonst ab)
   - Rollen und Datenbank per Init-Skript (`deploy/postgres-init`), wie lokal
   - `read_only`, `cap_drop: ALL`, `no-new-privileges`; nur Web ist veröffentlicht, und nur auf `127.0.0.1:3000` hinter einem Reverse Proxy mit TLS
5. **Prüfung ohne Docker**: `pnpm smoke:prod` baut die gleichen Bündel wie das Dockerfile und startet sie lokal im Produktionsmodus gegen eine frische Datenbank (7 Prüfungen). GitHub Actions baut die drei Images bei jedem Push (`push: false`) und prüft, dass sie nicht als root laufen.

## Konsequenzen
- Die Images werden nirgends veröffentlicht. Registry und Hosting folgen mit der Kostenfreigabe vor dem Go-live.
- Nachtrag 2026-12-08: Docker Desktop ist inzwischen installiert. Der vollständige Lauf von `docker-compose.prod.yml` wurde lokal geprüft (TESTING.md). Dabei fiel auf, dass ein nicht erreichbarer OIDC-Anbieter zu Fehler 500 führte; die Anmeldung leitet jetzt mit Hinweis zur Login-Seite zurück.
- TLS, Sicherungen im Betrieb und Überwachung sind nicht Teil der Images.
