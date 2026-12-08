# ADR 0012 | Aufgaben: einfacher Status, Projektbezug und Modulabhängigkeit

Status: angenommen (Meilenstein 7, 2026-12-08)

## Kontext
Phase 3 (Business MVP) sieht Aufgaben vor. Im Unterschied zu Instandhaltungsaufträgen (ADR 0010) sind Aufgaben interne Notizen zur Arbeit und kein Nachweis. Sie sollen schnell erfasst, erledigt und bei Bedarf wieder geöffnet werden können.

## Entscheidungen
1. **Drei Status** (offen, in Arbeit, erledigt), frei wechselbar:
   - Eine erledigte Aufgabe kann wieder geöffnet werden.
   - «Erledigt» verlangt Zeitpunkt und Person. Die Datenbank prüft das per CHECK (`tasks_completion`), beim Wiedereröffnen werden beide Angaben gelöscht.
   - Der Status wird über `PATCH /tasks/{id}` geändert. Die Zeile wird dabei gesperrt (`FOR UPDATE`), damit gleichzeitiges Erledigen sauber protokolliert wird.
2. **Bezüge** über zusammengesetzte Fremdschlüssel im selben Mandanten:
   - Projekt (optional), zuständige Person (optional, aktives Mitglied), erfassende und erledigende Person
   - Projekte mit Aufgaben sind nicht löschbar (409 `PROJECT_IN_USE`, Datenbank `RESTRICT`), wie bei erfasster Zeit.
3. **Modul `tasks`** hängt von `projects` ab:
   - Es ist Teil aller drei Branchenvorlagen.
   - Bestehende Mandanten erhalten es nicht automatisch. Es wird in Studio aktiviert (wie ADR 0007).
   - Systemrollen erhalten die Rechte additiv per Migration: Mitarbeit `tasks.read` und `tasks.write`, Lesezugriff `tasks.read`. Löschen (`tasks.delete`) hat nur die Administration.
4. **Alle Mitglieder mit `tasks.write` dürfen alle Aufgaben des Mandanten bearbeiten.** Für KMU ist das gewollt (gemeinsame Liste). Eine Einschränkung auf eigene Aufgaben folgt bei Bedarf mit einer zusätzlichen Berechtigung.
5. **Überfällig** wird berechnet (Fälligkeit vor heute in Europe/Zurich, nicht erledigt). Aufgaben ohne Fälligkeit stehen in der Sortierung am Schluss.
6. **Audit:** Erfassen, Ändern (Feldnamen), Statuswechsel (von, nach) und Löschen.

## Konsequenzen
- Keine Benachrichtigungen. E-Mails folgen mit einem lokalen Testpostfach und erst im Betrieb mit einem echten Mailserver (Kostenfreigabe am Schluss).
- Keine Unteraufgaben, Checklisten, Kommentare oder Anhänge. Anhänge kommen mit dem Dokumentenmodul.
