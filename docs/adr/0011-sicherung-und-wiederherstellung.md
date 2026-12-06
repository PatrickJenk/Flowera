# ADR 0011 | Sicherung und Wiederherstellung (lokal) und CSV-Exporte

Status: angenommen (Meilenstein 6, 2026-12-07)

## Kontext
Backlog F12 verlangt einen protokollierten Restore-Test vor dem Pilotbetrieb. Kostenpflichtige Dienste (verwaltete Datenbank, Objektspeicher) sind noch nicht freigegeben. Die eingebettete Entwicklungsdatenbank enthält kein `pg_dump`.

## Entscheidungen
1. **Logische Sicherung für lokale Umgebungen** (`pnpm db:backup`):
   - Alle Tabellen werden als JSON Lines exportiert, gelesen in einer Transaktion `REPEATABLE READ READ ONLY`. Das ergibt einen konsistenten Schnappschuss.
   - Ein Manifest hält Format, Zeitpunkt (UTC), Migrationsstand und pro Tabelle Zeilenzahl und SHA-256 fest.
   - Das Schema wird nicht gesichert. Es entsteht beim Wiederherstellen aus den Migrationen. Weicht der Migrationsstand ab, bricht die Wiederherstellung ab.
2. **Wiederherstellung** (`pnpm db:restore <ordner> --ja`):
   - Standardmässig in eine **neue** Datenbank. Die Entwicklungsdatenbank wird nur mit `--ersetzen` überschrieben.
   - Bricht ab, wenn die Zieldatenbank Daten enthält oder eine Datei nicht zur Prüfsumme passt.
   - Lädt mit `session_replication_role = replica`, also ohne Trigger und Fremdschlüsselprüfung. So spielt die Tabellenreihenfolge keine Rolle, und unveränderliche Datensätze (freigegebene Zeiten, erledigte Aufträge) lassen sich wieder einspielen. Danach gelten alle Trigger wieder.
   - Danach wird erneut exportiert und mit dem Manifest verglichen. Das Ergebnis steht in `restore-protokoll-<zeit>.json`.
   - Nur gegen lokale Datenbanken (Prüfung von `DB_HOST`).
3. **Sicherungen enthalten Personendaten.** Sie liegen in `.backups/` (in `.gitignore`), mit Dateirechten nur für den Besitzer, soweit das Betriebssystem das unterstützt.
4. **Betrieb:** Für den Pilot- und Produktivbetrieb gilt `pg_dump` oder die Sicherung eines verwalteten Dienstes in der Schweiz, mit Verschlüsselung, Aufbewahrungsfristen und regelmässigem Restore-Test. Das erfordert eine Kostenfreigabe. Das lokale Verfahren bleibt für Entwicklung, Tests und den Umzug von Testdaten.
5. **CSV-Exporte** (Zeiterfassung, Instandhaltung):
   - Format für Excel in der Schweiz: Semikolon, CRLF, UTF-8 mit BOM, Datum `TT.MM.JJJJ`, Zeitpunkte in Europe/Zurich.
   - Texte, die mit `= + - @`, Tab oder CR beginnen, erhalten ein Apostroph (Schutz gegen Formel-Injektion).
   - Gleiche Rechte- und Mandantenprüfung wie die Listen. Höchstens 10 000 Zeilen.
   - Jeder Export wird mit Filtern und Zeilenzahl im Audit Log festgehalten.
   - Antworten mit `Cache-Control: no-store`.
6. **Wirksame Berechtigungen:**
   - Der Kontext für das Kundenportal enthält nur Rechte aktiver Module und die Liste der aktiven Module.
   - Die Oberfläche blendet so Aktionen deaktivierter Module aus und zeigt eine passende Meldung.

## Konsequenzen
- Die Wiederherstellung umgeht Trigger. Sie ist deshalb nur mit Superuser-Rechten lokal möglich und nicht über die Anwendung erreichbar.
- Grosse Datenmengen (ab mehreren Millionen Zeilen) wären mit diesem Verfahren langsam. Dafür ist `pg_dump` vorgesehen.
