# ADR 0010 | Instandhaltungsaufträge: Statusablauf, Nummern und Unveränderlichkeit

Status: angenommen (Meilenstein 5, 2026-12-06)

## Kontext
Für das Energy MVP (F11) braucht es Aufträge mit Fälligkeit, Status und Audit. Ein erledigter Auftrag dient als Nachweis, zum Beispiel gegenüber Aufsicht oder Versicherung. Er darf deshalb nicht nachträglich verändert werden.

## Entscheidungen
1. **Fester Statusablauf** (offen, geplant, in Arbeit, abgeschlossen, abgebrochen):
   - Der Ablauf ist im Contract (`MAINTENANCE_TRANSITIONS`) und identisch im Datenbank-Trigger hinterlegt.
   - Die API liefert verständliche Fehler (409 `MAINTENANCE_TRANSITION_INVALID`).
   - Die Datenbank sichert auch andere Schreibwege ab, inklusive der Eigentümerrolle.
   - Konfigurierbare Workflows folgen erst mit dem Workflow Builder (Phase 5).
2. **Erledigt ist endgültig:**
   - Abgeschlossene und abgebrochene Aufträge sind unveränderlich und nicht löschbar (Trigger).
   - Abschluss verlangt Zeitpunkt, Person und Ergebnis, Abbruch eine Begründung (CHECK).
   - Löschen ist nur im Status «offen» möglich, sonst wird der Auftrag abgebrochen.
   - Neue Aufträge beginnen offen oder geplant. Ein Import historischer Aufträge braucht deshalb einen eigenen, protokollierten Weg.
3. **Auftragsnummer** `IH-000001`:
   - fortlaufend pro Mandant, vergeben unter einer Advisory-Sperre pro Mandant
   - eindeutig per Unique-Index, im Trigger unveränderlich
   - Lücken durch gelöschte offene Aufträge sind zulässig. Ein allgemeiner Nummernkreis-Dienst bleibt im Backlog.
4. **Bezüge:**
   - Anlage (Pflicht) und zuständige Person (optional) über zusammengesetzte Fremdschlüssel im gleichen Mandanten. Die zuständige Person muss Mitglied des Mandanten sein.
   - Anlagen mit Aufträgen sind nicht löschbar (API 409 `ASSET_HAS_ORDERS`, Datenbank `RESTRICT`).
5. **Überfällig** wird nicht gespeichert, sondern berechnet: Fälligkeit vor heute (Europe/Zurich), Auftrag nicht erledigt.
6. **Audit:** Erfassen, Ändern (Feldnamen), Statuswechsel (von, nach) und Löschen.

## Konsequenzen
- Korrekturen an erledigten Aufträgen erfolgen über einen neuen Auftrag mit Verweis. Ein Verweisfeld folgt bei Bedarf.
- Wiederkehrende Wartungspläne, Material, Kosten und Zeitbuchung auf Aufträge stehen im Backlog.
