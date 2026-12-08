# ADR 0016 | Anlagen-Import aus CSV

Status: angenommen (Meilenstein 11, 2026-12-08)

## Kontext
Ein Energieversorger übernimmt beim Start hunderte Anlagen aus Excel-Listen oder einem Altsystem. Das Erfassen von Hand ist zu aufwendig und fehleranfällig. Der Import muss ohne zusätzliche Dienste und ohne Kosten funktionieren.

## Entscheidungen
1. **Format**:
   - CSV wie aus Excel: Semikolon oder Komma (aus der Kopfzeile erkannt), Anführungszeichen, UTF-8 mit oder ohne BOM.
   - Windows-1252 («ANSI») erkennt der Browser beim Einlesen.
   - Deutsche Spaltennamen wie in der Vorlage `/vorlagen/anlagen-import.csv`. Unbekannte Spalten gelten als Fehler, damit Tippfehler nicht still Daten verlieren.
2. **Werte**:
   - Typ und Status als Bezeichnung («Trafostation») oder Schlüssel (`transformer_station`); leerer Status = «In Betrieb».
   - Datum als TT.MM.JJJJ oder JJJJ-MM-TT; Koordinaten mit Komma oder Punkt.
   - Alle übrigen Regeln kommen aus `createAssetSchema`, wie beim Erfassen von Hand.
3. **Hierarchie über Nummern**: «Übergeordnete Nummer» verweist auf eine bestehende Anlage des Mandanten oder eine Zeile derselben Datei, in beliebiger Reihenfolge. Geprüft werden unbekannte Nummern, Zyklen in der Datei und höchstens 8 Ebenen. Die Datenbank prüft Zyklen und Tiefe zusätzlich (Trigger aus 0005).
4. **Nur Neuanlage**: Bestehende Anlagen werden nicht geändert. Eine vergebene Nummer ist ein Fehler. Aktualisieren per Import folgt bei Bedarf.
5. **Zwei Schritte, alles oder nichts**:
   - `POST t/{slug}/assets/import` mit `dryRun: true` prüft und liefert pro Zeile die Fehler (Zeilennummer der Datei).
   - Mit `dryRun: false` wird nur gespeichert, wenn keine Zeile einen Fehler hat, in einer Transaktion. Übergeordnete Anlagen werden zuerst angelegt.
   - Ein Audit-Eintrag `asset.import` hält die Anzahl fest.
6. **Grenzen**: höchstens 1000 Zeilen und 200 000 Zeichen pro Datei (JSON-Grenze der API 256 KB). Recht `assets.write`, Modul «Anlagen» aktiv, Mandant aus dem Kontext (RLS), nie aus der Datei.

## Konsequenzen
- Grössere Datenübernahmen werden in mehreren Dateien importiert.
- Import von Instandhaltungsaufträgen, Wartungsplänen oder Kontakten folgt bei Bedarf nach demselben Muster.
