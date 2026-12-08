# ADR 0013 | Wiederkehrende Wartungspläne und Hintergrundjob

Status: angenommen (Meilenstein 8, 2026-12-08)

## Kontext
Inspektionen und Wartungen wiederholen sich in festen Abständen, zum Beispiel jährlich oder halbjährlich. Bisher musste jeder Auftrag von Hand erfasst werden (ADR 0010). Die Lösung soll ohne zusätzliche Dienste und ohne Kosten laufen.

## Entscheidungen
1. **Plan pro Anlage**:
   - Ein Plan hat Titel, Art, Priorität, zuständige Person, Intervall (1 bis 120 Wochen, Monate oder Jahre), erste Fälligkeit und Vorlauf (0 bis 365 Tage).
   - Er kann aktiv oder pausiert sein.
   - Die Rechte sind dieselben wie bei Aufträgen (`maintenance.read`, `.write`, `.delete`). Es braucht deshalb keine neue Berechtigung und keine Rollenmigration.
2. **Kalendertreue Termine**:
   - Fälligkeiten werden immer ab der ersten Fälligkeit berechnet (`occurrence(start, n)` im Contract), nicht vom letzten Termin aus.
   - Dadurch verrutschen Monatsenden nicht (31.01., 28.02., 31.03.).
   - Erledigungsdatum und Verspätung verschieben den Rhythmus nicht.
3. **Erzeugung**:
   - Ein Auftrag entsteht ab «Fälligkeit minus Vorlauf», im Status «offen», mit Planbezug und der zuständigen Person des Plans (falls sie noch aktives Mitglied ist).
   - **Höchstens ein nicht erledigter Auftrag pro Plan.** Die API prüft das, zusätzlich sichert ein eindeutiger Teilindex in der Datenbank es auch bei gleichzeitiger Erzeugung ab. Solange ein Auftrag offen ist, wartet der Plan.
   - Verpasste Termine (z. B. nach einer Pause) werden nicht einzeln nachgeholt. Es entsteht ein Auftrag für die älteste offene Fälligkeit, der nächste Termin liegt danach heute oder später. Die Zahl der übersprungenen Termine steht im Audit.
   - Der Planbezug eines Auftrags ist unveränderlich (Trigger). Pläne mit Aufträgen sind nicht löschbar, nur pausierbar. Anlagen mit Plänen sind nicht löschbar.
   - Eine Änderung von Startdatum oder Intervall berechnet die nächste Fälligkeit neu, nach dem letzten erzeugten Auftrag.
4. **Hintergrundjob im API-Prozess** (`MaintenanceScheduler`):
   - kein zusätzlicher Dienst, keine Warteschlange, keine Kosten
   - 10 Sekunden nach dem Start, danach alle `MAINTENANCE_SCHEDULER_MINUTES` (Standard 60, in Tests und E2E 0 = aus)
   - Die Mandantenliste kommt aus der Kontrollebene (`flowera_platform`, nur `tenant_modules` und `tenants`). Die Erzeugung läuft pro Mandant über `flowera_app` mit RLS.
   - Mehrere API-Instanzen sind unkritisch: Zeilensperren und der Teilindex verhindern doppelte Aufträge.
   - Automatisch erzeugte Aufträge erscheinen im Audit ohne Person (Request-ID `scheduler-…`). Erzeugung per Schaltfläche wird der Person zugeordnet.
5. **Schaltflächen**: «Fällige Pläne jetzt prüfen» (alle Pläne, mit Vorlauf) und «Auftrag jetzt erzeugen» (ein Plan, ohne Vorlauf).

## Konsequenzen
- Pläne pro Anlagentyp (ein Plan für alle Trafostationen) folgen erst bei Bedarf, zusammen mit den Fachkatalogen.
- Ein externer Zeitplaner (z. B. im Hosting) ist nicht nötig. Bei sehr vielen Mandanten wird der Job später in einen eigenen Prozess verschoben.
- Benachrichtigungen über neue Aufträge folgen mit dem E-Mail-Modul (lokales Testpostfach, echter Mailserver erst mit Kostenfreigabe).
