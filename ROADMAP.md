# Roadmap

| Phase | Inhalt | Status |
| --- | --- | --- |
| 1 Foundation | Monorepo, DB, Auth, Mandanten, Rollen, Design System, Tests | **abgeschlossen (Meilenstein 1)**, Review offen |
| 2 Studio MVP | Mandanten, Module, Vorlagen, Branding, Logo, Navigation, Konfigurationsversionen mit Vorschau und Rücksetzen | **umgesetzt (Meilenstein 3)**, Review offen |
| 3 Business MVP | CRM/Kontakte ✓, Projekte ✓, Zeiterfassung ✓, Dashboard ✓, Aufgaben ✓, Dokumente | grösstenteils umgesetzt (Meilensteine 2 und 7), Dokumente offen |
| 4 Energy MVP | Anlagen ✓ (Hierarchie, Standort), Instandhaltungsaufträge ✓, Wartungspläne ✓, PostGIS-Vorbereitung ✓ (ADR 0009) | **umgesetzt (Meilensteine 4 und 5)**, Review und Pilotvalidierung offen |
| 5 Low Code | Custom Fields, Form/Workflow/Dashboard/Report/Document Builder | geplant |
| 6 Weitere Branchen | Engineering, Handwerk, erweiterte Energy-Module, Connect, Self Service | geplant |
| Cloud | Container ✓ (Images, Compose, ADR 0014), Hosting CH, Backup/Restore, Monitoring, CI/CD | Images vorbereitet (Meilenstein 9), Rest geplant |

Regulatorische Berechnungen (Netzkosten, Tarife, ElCom), Energieabrechnung, Metering und Netzsteuerung erst nach fachlicher Validierung. Die Unternehmenswebsite ist separat und erst nach Pilotfreigabe vorgesehen.

## Erledigt
- Meilenstein 1: Foundation (2026-12-05)
- Meilenstein 2: Projekte und Zeiterfassung, Git-Repository unter `C:\dev` (2026-12-06)
- Meilenstein 3: Konfigurationsversionen, Logo, Entra ID Vorbereitung (2026-12-06)
- Meilenstein 4: Anlagenregister (2026-12-06)
- Meilenstein 5: Instandhaltung (2026-12-06)
- Meilenstein 6: Sicherung, Wiederherstellung (lokal) und CSV-Exporte (2026-12-07)
- Meilenstein 7: Aufgaben (2026-12-08)
- Meilenstein 8: Wiederkehrende Wartungspläne (2026-12-08)
- Meilenstein 9: Container-Images, lokal ohne Docker geprüft (2026-12-08)
- Meilenstein 10: Zeit auf Instandhaltungsaufträge (2026-12-08)
- Container-Test mit Docker Desktop (2026-12-08)
- Meilenstein 11: Anlagen-Import aus CSV (2026-12-08)
- Meilenstein 12: Globale Suche (2026-12-08)

## Nächste Meilensteine
Ohne Kosten (laufend): die übrigen kostenlosen Punkte aus dem Backlog, zum Beispiel ein lokales Testpostfach für E-Mails. Alle Kostenfreigaben (Hosting, Mailserver, Sicherung, Überwachung, Speicher) kommen gesammelt als letzter Schritt vor dem Go-live.

6. Review des Energy MVP mit dem Pilotkunden, Test mit echtem Entra Mandanten
7. Betrieb vorbereiten: Backup und Restore im Betrieb (F12), Hosting in der Schweiz (Kostenfreigabe nötig)
