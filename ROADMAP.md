# Roadmap

| Phase | Inhalt | Status |
| --- | --- | --- |
| 1 Foundation | Monorepo, DB, Auth, Mandanten, Rollen, Design System, Tests | **abgeschlossen (Meilenstein 1)**, Review offen |
| 2 Studio MVP | Mandanten, Module, Vorlagen, Branding, Navigation, Kundenübersicht | grösstenteils umgesetzt; offen: Konfigurationsversionen, Vorschau/Rollback, Logo-Upload |
| 3 Business MVP | CRM/Kontakte ✓, Projekte ✓, Zeiterfassung ✓, Dashboard ✓, Aufgaben, Dokumente | grösstenteils umgesetzt (Meilenstein 2) |
| 4 Energy MVP | Anlagen (Hierarchie, Standort), technische Aufträge, Instandhaltung, PostGIS-Vorbereitung | geplant |
| 5 Low Code | Custom Fields, Form/Workflow/Dashboard/Report/Document Builder | geplant |
| 6 Weitere Branchen | Engineering, Handwerk, erweiterte Energy-Module, Connect, Self Service | geplant |
| Cloud | Container, Hosting CH, Backup/Restore, Monitoring, CI/CD | geplant |

Regulatorische Berechnungen (Netzkosten, Tarife, ElCom), Energieabrechnung, Metering und Netzsteuerung erst nach fachlicher Validierung. Die Unternehmenswebsite ist separat und erst nach Pilotfreigabe vorgesehen.

## Erledigt
- Meilenstein 1: Foundation (2026-12-05)
- Meilenstein 2: Projekte und Zeiterfassung, Git-Repository unter `C:\dev` (2026-12-06)

## Nächste Meilensteine
3. Studio: Konfigurationsversionen mit Vorschau und Rücksetzen, Logo-Upload; Entra ID Anbindung dokumentieren, MFA-Prüfung (`amr`/`acr`) für Administratoren
4. Energy MVP: Anlagen (F10) mit Hierarchie und Standort, PostGIS-Evaluation
5. Energy MVP: Wartungsaufträge (F11) mit Fälligkeit, Status und Audit
