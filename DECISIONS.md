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
| [0007](docs/adr/0007-modulausbau-und-zeitfreigabe.md) | Ausbau von Modulen und Freigabe von Zeiteinträgen | angenommen |
| [0008](docs/adr/0008-konfigurationsversionen-und-dateien.md) | Versionierte Mandantenkonfiguration und Logos | angenommen |
| [0009](docs/adr/0009-anlagenregister-und-standorte.md) | Anlagenregister: Hierarchie und Standorte ohne PostGIS | angenommen |
| [0010](docs/adr/0010-instandhaltungsauftraege.md) | Instandhaltungsaufträge: Statusablauf, Nummern und Unveränderlichkeit | angenommen |
| [0011](docs/adr/0011-sicherung-und-wiederherstellung.md) | Sicherung und Wiederherstellung (lokal) und CSV-Exporte | angenommen |
| [0012](docs/adr/0012-aufgaben.md) | Aufgaben: einfacher Status, Projektbezug und Modulabhängigkeit | angenommen |
| [0013](docs/adr/0013-wartungsplaene.md) | Wiederkehrende Wartungspläne und Hintergrundjob | angenommen |
| [0014](docs/adr/0014-container-images.md) | Container-Images, Laufzeit-Weiterleitung und Produktions-Smoke-Test | angenommen |
| [0015](docs/adr/0015-zeit-auf-auftraegen.md) | Zeit auf Instandhaltungsaufträge buchen | angenommen |
| [0016](docs/adr/0016-anlagen-import.md) | Anlagen-Import aus CSV | angenommen |
| [0017](docs/adr/0017-globale-suche.md) | Globale Suche | angenommen |

## Offene Entscheidungen

| Thema | Benötigt bis |
| --- | --- |
| OIDC-Provider: **Microsoft Entra ID** (entschieden 2026-12-06), Mandanten-Konfiguration und MFA-Prüfung offen | vor Pilot |
| Hosting-Standort Schweiz, RPO/RTO | vor Pilot |
| PostGIS für Anlagen/GIS (Phase 4) | vor F10 |
