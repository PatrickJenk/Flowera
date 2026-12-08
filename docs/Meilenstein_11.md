# Meilenstein 11 | Anlagen-Import aus CSV (ohne Kosten)

## Plan
1. Contract: CSV-Leser, Spalten der Vorlage, Umwandlung von Typ, Status und Datum, Ergebnisformat
2. API `POST t/{slug}/assets/import`: Prüfung pro Zeile, Hierarchie über Nummern, Zyklen und Tiefe, Import in einer Transaktion, Audit
3. Web: Seite «Anlagen importieren» mit Vorlage, Prüfergebnis pro Zeile und Import; Schaltfläche «Importieren» in der Anlagenliste
4. Tests, Dokumentation, Commit und Push

## Annahmen
- Der Import legt nur neu an; vergebene Nummern sind Fehler.
- Excel-Dateien kommen als UTF-8 oder Windows-1252; der Browser erkennt beides.

## Dateien
`packages/contracts/src/asset-import.ts`, `apps/api/src/assets/asset-import.service.ts`, `apps/api/src/assets/assets.controller.ts`, `apps/api/src/app.module.ts`, `apps/web/src/components/asset-import-form.tsx`, `apps/web/src/app/t/[slug]/anlagen/import/page.tsx`, Anlagenliste, `apps/web/public/vorlagen/anlagen-import.csv`, Tests, ADR 0016

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| I1 | Eine gültige Datei mit Hierarchie (auch Unteranlage vor ihrer übergeordneten Anlage) wird geprüft und danach vollständig importiert, mit Audit (API- und Browsertest). |
| I2 | Fehler pro Zeile (Typ, Status, Datum, Koordinate, doppelte oder vergebene Nummer, unbekannte oder fremde übergeordnete Anlage, Zyklus, Tiefe); dann wird nichts gespeichert (API-Test). |
| I3 | Kopfzeile wird geprüft (unbekannte und fehlende Spalten); CSV mit Semikolon, Komma, Anführungszeichen und BOM wird gelesen (Contract- und API-Test). |
| I4 | Nur mit `assets.write`, CSRF-Schutz und aktivem Modul (API-Test); Lesende sehen keinen Import (Browsertest). |
| I5 | Importseite ohne axe-Verstösse (Browsertest). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |
## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md).
