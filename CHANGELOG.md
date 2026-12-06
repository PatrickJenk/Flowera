# Changelog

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
