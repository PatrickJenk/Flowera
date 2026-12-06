# ADR 0001: Modularer Monolith und Technologie-Stack

Status: angenommen (Meilenstein 1, 2026-12-05). Bestätigt [docs/Systemarchitektur.md](../Systemarchitektur.md).

## Kontext
Flowera soll individuelle ERP-Systeme aus wiederverwendbaren Modulen zusammenstellen, ohne kundenspezifische Codebasen. Das Team ist klein; Betrieb und Sicherheit sollen beherrschbar bleiben.

## Entscheidung
- pnpm-Monorepo, TypeScript strict, ESM
- Next.js 16 (Web), NestJS 12 (API), PostgreSQL 18, Prisma 7 (Driver Adapter `pg`)
- Ein API-Prozess als modularer Monolith; Module sind Pakete/Ordner mit Manifest, keine Dienste
- Versionen beim Initialisieren geprüft: TypeScript 6.0 statt 7.0, weil `@nestjs/swagger` und `typescript-eslint` TS 7 noch nicht unterstützen; ESLint 9 statt 10, weil die Next.js-ESLint-Plugins 10 noch nicht unterstützen; Prisma 7.10 (stabil) statt 8.0 RC

## Konsequenzen
Einfache Entwicklung und Deployment. Grenzen zwischen Modulen werden durch Registry, Guards und Verträge erzwungen, nicht durch Prozessgrenzen. Eine spätere Auslagerung einzelner Module bleibt möglich.
