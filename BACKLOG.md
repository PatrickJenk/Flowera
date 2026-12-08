# Backlog

Quelle: [docs/Backlog.csv](docs/Backlog.csv) (Status nachgeführt). «Umgesetzt» heisst: Akzeptanzkriterium technisch erfüllt und getestet, menschliche Freigabe noch offen.

| ID | Prio | Epic | Akzeptanzkriterium | Status | Nachweis |
| --- | --- | --- | --- | --- | --- |
| F01 | P0 | Workspace und CI | Install, lint, typecheck, test und build dokumentiert | Umgesetzt | README, SETUP, TESTING; CI nur Vorlage |
| F02 | P0 | Datenbank und Mandanten | Zwei Mandanten; Cross Tenant Referenz scheitert | Umgesetzt | `rls.test.ts`, `api-isolation.test.ts` |
| F03 | P0 | Auth und Rollen | Nicht berechtigte API liefert 403; keine Datenlecks | Umgesetzt | `api-*.test.ts`, E2E |
| F04 | P0 | Modulregister | Abhängigkeiten und Zyklen geprüft | Umgesetzt | `registry.test.ts` |
| F05 | P0 | Studio | Mandant aus Vorlage erstellen; Audit vorhanden | Umgesetzt | `api-admin.test.ts`, E2E |
| F06 | P0 | Modulzugriff | Deaktivierte Module API und UI gesperrt; Daten bleiben | Umgesetzt | `api-admin.test.ts`, E2E |
| F07 | P1 | Kontakte | CRUD mit Mandantentests | Umgesetzt | `api-isolation.test.ts`, E2E |
| F08 | P1 | Projekte | Kontaktbezug und Status validiert | Umgesetzt | `api-projects-time.test.ts`, `rls.test.ts`, E2E |
| F09 | P1 | Zeiterfassung | Projektbezug, Dauer und Freigabe validiert | Umgesetzt | `api-projects-time.test.ts`, `rls.test.ts`, E2E |
| F10 | P1 | Anlagen | Hierarchie und Standort mit Mandantentests | Umgesetzt | Meilenstein 4, ADR 0009 |
| F11 | P1 | Wartung | Auftrag, Fälligkeit, Status und Audit | Umgesetzt | Meilenstein 5, ADR 0010 |
| F12 | P0 | Security und Restore | Isolation E2E, Scan und Restore protokolliert | Teilweise | Isolation E2E, `pnpm audit` und protokollierter Restore lokal erledigt (ADR 0011); Sicherung im Betrieb offen |
| F13 | P2 | Website | Erst nach Pilotfreigabe | Offen | |

## Weitere Punkte aus Meilenstein 5

- ~~Wiederkehrende Wartungspläne mit automatischer Auftragserzeugung~~ (Meilenstein 8, je Anlage; Pläne je Anlagentyp offen)
- ~~Zeitbuchung auf Aufträge~~ (Meilenstein 10, ADR 0015); Material und Kosten auf Aufträgen offen
- Protokollierter Import historischer Aufträge
- Verweis eines Korrekturauftrags auf einen erledigten Auftrag
- Benachrichtigung bei Zuweisung und Überfälligkeit (E-Mail, nach Datenschutzprüfung)

## Weitere Punkte aus Meilenstein 4

- PostGIS (`geography`), Umkreissuche, LV95-Koordinaten, Kartenansicht nach Datenschutzprüfung
- Fachkataloge (Spannungsebenen, Leistungsklassen) mit dem Pilotkunden
- Schrittweises Laden des Anlagenbaums für mehr als 2000 Anlagen
- ~~Import von Anlagen (CSV) mit Vorschau~~ (Meilenstein 11, ADR 0016); Aktualisieren bestehender Anlagen per Import offen

## Weitere Punkte aus Meilenstein 3

- Kontoverknüpfung durch Administration (OIDC Subject), wenn der Provider keinen E-Mail-Bestätigungs-Claim liefert
- Test mit echtem Entra Mandanten (Claims `email`, `xms_edov`, `amr`)
- Aufräumen nicht verwendeter Logos
- Objektspeicher mit Virenprüfung für Dokumente

## Weitere Punkte aus Meilenstein 2

- Storno oder Korrekturbuchung für freigegebene Zeiteinträge
- Automatische Projektnummern pro Mandant (Nummernkreis)
- Export der Zeiten (CSV) und Auswertung pro Projekt und Person
- Sammel-Einreichen und Sammel-Freigabe

## Weitere Punkte aus Meilenstein 1

- ~~Globale Suche~~ (Meilenstein 12, ADR 0017)
- Nonce-basierte CSP
- Gemeinsamer Speicher für Rate Limiting bei mehreren Instanzen
- Internationalisierung (Textkatalog), Dark Mode aktivieren
- Datenexport, Aufbewahrungsfristen, Backup/Restore
- ~~Container-Images für API und Web~~ (Meilenstein 9, ADR 0014)
