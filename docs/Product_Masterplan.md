# Flowera Product Masterplan
## Ziel
Ein konfigurierbares ERP mit gemeinsamem Core, versionierten Modulen, Branchenvorlagen und isolierten Mandanten. Studio ist das interne Werkzeug; Kunden erhalten eine eigenständige Oberfläche mit ihrem Branding und aktivierten Modulen.
## MVP
Core: Organisation, Benutzer, Mitgliedschaften, Rollen, Modulregister, Mandantenkonfiguration, Audit Log, Navigation und Dashboard. Gemeinsame Module: Kontakte, Projekte, Zeiterfassung. Energy Pilot: Anlagenregister und Wartungsaufträge. Studio: Mandant erstellen, Vorlage auswählen, Module mit Abhängigkeiten aktivieren, Branding und erlaubte Einstellungen speichern. Keine frei programmierbaren Kundenworkflows im MVP.
## Ausbau
Engineering: SIA Phasen als konfigurierbare Vorlage, Honorare, Ressourcen, Projektcontrolling. Handwerk: Service, Montage, Material, mobile Rapporte. Energie: GIS, Inspektionen, Anlagenhierarchie, Dokumente, Netzkosten und Reporting nach Fachprüfung. Metering, Billing, Tarifkalkulation, Finanzbuchhaltung und SCADA Steuerung ausdrücklich nicht im MVP. Bestehende Systeme über abgesicherte APIs integrieren.
## Konfigurationsmodell
Globale Moduldefinition → versionierte Branchenvorlage → Mandantenkonfiguration → erlaubte Benutzerpräferenzen. Abhängigkeiten vor Aktivierung validieren. Deaktivierung versteckt Funktionen und sperrt API Zugriffe, löscht keine Daten. Änderungen versionieren, protokollieren und mit Vorschau bestätigen. Kundenspezifische Felder erst mit typisierten Schemas, Validierung und Migrationen ergänzen.
## Pilotablauf
Discovery, Prozessmapping, Fit Gap, Konfiguration, Testdatenimport, Abnahme, Schulung, kontrollierte Einführung, Support und Feedback. Kein Produktivbetrieb vor Security Review und Wiederherstellungstest.
## Definition of Done
Akzeptanzkriterien erfüllt, serverseitige Autorisierung, Mandantentrennung getestet, Migration reversibel oder dokumentierter Recovery Plan, Tests erfolgreich, Dokumentation aktualisiert, menschliche Freigabe.
