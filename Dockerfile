# syntax=docker/dockerfile:1.7
# Container-Images für Flowera (ADR 0014). Ein Build, drei Ziele:
#   docker build --target api     -t flowera-api .
#   docker build --target migrate -t flowera-migrate .
#   docker build --target web     -t flowera-web .
# Lokal ohne Docker geprüft mit `pnpm smoke:prod` (gleiche Pakete), Images baut die CI.

ARG NODE_IMAGE=node:24.23.0-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV CI=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1
RUN npm install --global --no-fund --no-audit pnpm@11.29.0
WORKDIR /app

# ---------- Build: Abhängigkeiten, Prisma Client, API und Web ----------
FROM base AS build
COPY . .
# hoisted: echte Ordner statt Verknüpfungen, damit Next.js standalone und pnpm deploy
# vollständig kopierbar sind.
RUN pnpm install --frozen-lockfile --config.node-linker=hoisted
RUN pnpm build
# API nur mit Laufzeit-Abhängigkeiten; Migrationspaket zusätzlich mit Prisma CLI.
RUN pnpm --filter @flowera/api deploy --prod --legacy /out/api \
 && pnpm --filter @flowera/api deploy --legacy /out/migrate

# ---------- Migrationen (einmalig vor dem API-Start, Rolle flowera_owner) ----------
FROM ${NODE_IMAGE} AS migrate
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/migrate ./
USER node
# Erwartet DATABASE_OWNER_URL.
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy"]

# ---------- API (Rollen flowera_app und flowera_platform) ----------
FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production \
    API_HOST=0.0.0.0 \
    API_PORT=4000
WORKDIR /app
COPY --from=build /out/api ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/main.js"]

# ---------- Web (Next.js standalone) ----------
FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/login').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
# Erwartet API_INTERNAL_URL (z. B. http://api:4000), gelesen zur Laufzeit in src/proxy.ts.
CMD ["node", "apps/web/server.js"]
