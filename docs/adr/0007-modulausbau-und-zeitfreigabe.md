# ADR 0007 | Ausbau von Modulen und Freigabe von Zeiteinträgen

Status: angenommen (Meilenstein 2, 2026-12-06)

## Kontext
Mit Projekten und Zeiterfassung werden zwei bisher «geplante» Module verfügbar. Bestehende Mandanten haben diese Module über ihre Branchenvorlage vorgesehen, aber nicht aktiviert. Zeiteinträge sind eine Grundlage für spätere Auswertungen. Sie müssen deshalb nachvollziehbar und nach der Freigabe unveränderlich sein.

## Entscheidungen
1. **Keine automatische Aktivierung bei bestehenden Mandanten.** Ein neu verfügbares Modul wird nur bei neuen Mandanten aus der Vorlage aktiviert. Bei bestehenden Mandanten aktiviert Flowera Studio es bewusst. Das wird protokolliert (Masterplan: Konfigurationsänderungen sind bestätigt und protokolliert).
2. **Systemrollen werden per Datenmigration erweitert.** Die Migration ergänzt nur Rechte, sie entfernt keine. Eigene Rollen der Mandanten bleiben unverändert.
3. **Rechte der Zeiterfassung:**
   - `time.entries.own`: eigene Zeit erfassen, einreichen und ändern
   - `time.entries.read`: Zeiten aller Mitglieder sehen
   - `time.entries.approve`: Zeiten prüfen

   Fremde Einträge ändert niemand über die API, auch nicht die Administration.
4. **Vier Augen Prinzip, mehrfach abgesichert:**
   - Service: Wer den eigenen Eintrag prüfen will, erhält 403 `SELF_REVIEW`.
   - Datenbank: CHECK `reviewed_by_id <> user_id`.
5. **Unveränderlichkeit freigegebener Einträge** sichert ein Datenbank-Trigger. Er greift auch für die Eigentümerrolle. Korrekturen nach einer Freigabe brauchen ein späteres, eigenes Storno-Konzept.
6. **Person und Prüfer sind Mitgliedschaften:** zusammengesetzter Fremdschlüssel `(tenant_id, user_id)` auf `memberships`. Personen ohne Mitgliedschaft im Mandanten können keine Zeit haben.
7. **Tageslimit von 24 Stunden pro Person:**
   - Die Prüfung läuft im Service unter einem transaktionsgebundenen Advisory Lock pro Person und Tag.
   - Parallele Buchungen sind damit serialisiert. Ein Test belegt das.
8. **Datum ohne Uhrzeit** (`DATE`). Der Stichtag «heute» wird in Europe/Zurich bestimmt, Zeitstempel bleiben in UTC.

## Konsequenzen
- Der Studio-Administrator muss Projekte und Zeiterfassung für bestehende Pilotmandanten aktivieren.
- Ein Mandant mit aktivem Modul Zeiterfassung kann Projekte erst deaktivieren, wenn die Zeiterfassung deaktiviert ist. Das ergibt sich aus den Abhängigkeiten.
- Das Löschen eines Projekts mit erfasster Zeit ist blockiert (409). Projekte werden stattdessen abgeschlossen oder abgebrochen.
