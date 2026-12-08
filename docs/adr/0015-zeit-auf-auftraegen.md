# ADR 0015 | Zeit auf Instandhaltungsaufträge buchen

Status: angenommen (Meilenstein 10, 2026-12-08)

## Kontext
Zeit konnte bisher nur auf Projekte gebucht werden (ADR 0007). In der Energieversorgung entsteht ein grosser Teil der Arbeit an Anlagen über Instandhaltungsaufträge (ADR 0010, 0013). Diese Zeit soll ohne Hilfsprojekt erfasst, freigegeben und am Auftrag ausgewiesen werden.

## Entscheidungen
1. **Ein Zeiteintrag hat genau ein Ziel**: ein Projekt oder einen Instandhaltungsauftrag.
   - `time_entries.project_id` wird optional; neu ist `maintenance_order_id`.
   - Die Datenbank erzwingt genau ein Ziel (`CHECK time_entries_one_target`), dazu einen zusammengesetzten Fremdschlüssel nur auf Aufträge desselben Mandanten.
   - Die Migration ist nicht destruktiv; bestehende Einträge behalten ihr Projekt.
2. **Gleicher Ablauf wie bei Projekten**: Entwurf, Einreichen, Vier Augen Freigabe, Tageslimit 24 Stunden, keine Buchung in der Zukunft, Unveränderlichkeit freigegebener Einträge (Trigger aus 0003).
3. **Buchbare Aufträge**: offen, geplant, in Arbeit und abgeschlossen. Abgeschlossene bleiben buchbar, weil Zeit oft erst nach der Arbeit erfasst wird. Auf abgebrochene Aufträge wird nicht gebucht und nicht eingereicht.
4. **Rechte und Module**:
   - Buchen auf einen Auftrag verlangt `time.entries.own` und `maintenance.read` bei aktivem Modul «Instandhaltung». Fehlt eines davon, antwortet die API wie bei einem unbekannten Auftrag (422, ohne Hinweis auf seine Existenz).
   - Das Modul «Zeiterfassung» hängt weiterhin nur von «Projekte» ab. Die Buchung auf Aufträge ist eine optionale Verbindung, keine neue Modulabhängigkeit.
   - Bestehende Einträge bleiben lesbar, auch wenn die Instandhaltung später gesperrt wird.
5. **Ausweis am Auftrag**: Die Detailansicht zeigt gebuchte und freigegebene Stunden sowie die Anzahl Einträge, ohne Personenbezug, nur bei aktivem Modul «Zeiterfassung».
6. **Löschschutz**: Aufträge mit gebuchter Zeit sind nicht löschbar (409 `ORDER_HAS_TIME`, zusätzlich `ON DELETE RESTRICT`); sie werden abgebrochen.
7. **CSV-Export** der Zeiterfassung erhält die Spalten «Auftragsnummer» und «Auftrag».

## Konsequenzen
- Auswertungen pro Anlage (Summe über alle Aufträge) und Kosten folgen mit dem Kostenmodul.
- Material auf Aufträgen bleibt im Backlog.
