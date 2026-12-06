# Roadmap

| Phase | Inhalt | Status |
| --- | --- | --- |
| 1 Foundation | Monorepo, DB, Auth, Mandanten, Rollen, Design System, Tests | **abgeschlossen (Meilenstein 1)**, Review offen |
| 2 Studio MVP | Mandanten, Module, Vorlagen, Branding, Navigation, Kundenübersicht | grösstenteils umgesetzt; offen: Konfigurationsversionen, Vorschau/Rollback, Logo-Upload |
| 3 Business MVP | CRM/Kontakte ✓, Projekte, Aufgaben, Zeiterfassung, Dashboard ✓, Dokumente | begonnen |
| 4 Energy MVP | Anlagen (Hierarchie, Standort), technische Aufträge, Instandhaltung, PostGIS-Vorbereitung | geplant |
| 5 Low Code | Custom Fields, Form/Workflow/Dashboard/Report/Document Builder | geplant |
| 6 Weitere Branchen | Engineering, Handwerk, erweiterte Energy-Module, Connect, Self Service | geplant |
| Cloud | Container, Hosting CH, Backup/Restore, Monitoring, CI/CD | geplant |

Regulatorische Berechnungen (Netzkosten, Tarife, ElCom), Energieabrechnung, Metering und Netzsteuerung erst nach fachlicher Validierung. Die Unternehmenswebsite ist separat und erst nach Pilotfreigabe vorgesehen.

## Vorschlag nächster Meilenstein (2)

1. Projekt in Git-Repository ausserhalb von OneDrive überführen, CI aktivieren
2. Projekte (F08) und Zeiterfassung (F09), damit Modulabhängigkeiten im Produkt nutzbar werden
3. Studio: Konfigurationsversionen mit Vorschau und Rücksetzen, Logo-Upload
4. OIDC mit dem gewählten Provider anbinden, MFA-Prüfung (`amr`/`acr`) für Administratoren
5. Danach Energy MVP: Anlagen (F10) mit PostGIS-Evaluation, Wartung (F11)
