# Architekturentscheidungen

| ADR | Titel | Status |
| --- | --- | --- |
| [001](docs/Systemarchitektur.md) | Systemarchitektur (Vorschlag aus Planung) | durch 0001 bestätigt |
| [0001](docs/adr/0001-modularer-monolith-und-technologie.md) | Modularer Monolith und Technologie-Stack | angenommen |
| [0002](docs/adr/0002-lokale-laufzeitumgebung.md) | Portable lokale Laufzeitumgebung | angenommen |
| [0003](docs/adr/0003-mandantentrennung.md) | Mandantentrennung mit RLS und getrennten DB-Rollen | angenommen |
| [0004](docs/adr/0004-rollen-und-berechtigungen.md) | Rollen und Berechtigungen | angenommen |
| [0005](docs/adr/0005-authentifizierung.md) | Authentifizierung über OIDC und lokaler Testmodus | angenommen |
| [0006](docs/adr/0006-api-vertraege-und-validierung.md) | Gemeinsame API-Verträge mit Zod | angenommen |

## Offene Entscheidungen

| Thema | Benötigt bis |
| --- | --- |
| OIDC-Provider für Pilotkunden (z. B. Entra ID, Keycloak, Zitadel) | vor Pilot |
| Hosting-Standort Schweiz, RPO/RTO | vor Pilot |
| Projekt aus OneDrive in Git-Repository überführen | sofort empfohlen |
| PostGIS für Anlagen/GIS (Phase 4) | vor F10 |
