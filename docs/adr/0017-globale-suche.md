# ADR 0017 | Globale Suche

Status: angenommen (Meilenstein 12, 2026-12-08)

## Kontext
Bisher konnte nur innerhalb einer Liste gesucht werden. Wer eine Nummer oder einen Namen kennt, aber nicht weiss, ob es eine Anlage, ein Auftrag oder ein Projekt ist, musste mehrere Listen durchsuchen.

## Entscheidungen
1. **Ein Endpunkt** `GET t/{slug}/search?q=` (2 bis 100 Zeichen) für jedes Mitglied des Mandanten.
2. **Nur sichtbare Bereiche**: Kontakte, Projekte, Aufgaben, Anlagen und Instandhaltungsaufträge werden nur durchsucht, wenn das Modul aktiv ist und die Person das Leserecht hat. RLS begrenzt jede Abfrage auf den Mandanten.
3. **Gleiche Felder wie die Listen** (Name, Nummer, Titel, Ort, Seriennummer, Kunde, Anlage). Auftragsnummern werden auch als «IH-000001» oder «1» erkannt.
4. **Pro Bereich höchstens 5 Treffer und das Total**. Die Seite verweist mit «Alle N anzeigen» auf die Liste mit demselben Suchbegriff.
5. **PostgreSQL `ILIKE`** ohne zusätzlichen Index oder Suchdienst. Das reicht für die MVP-Grösse (tausende Datensätze pro Mandant) und kostet nichts. Volltext (`tsvector`, Umlaute, Rangfolge) folgt bei Bedarf.
6. **Platzhalter sind Text**: Prisma maskiert `%` und `_` in `contains` nicht. Der gemeinsame Helfer `containsText` behandelt sie und `\` als normale Zeichen, in der globalen Suche und in allen Listen.
7. **Kein Audit der Suchbegriffe**: Suchbegriffe können Personendaten enthalten und werden nicht protokolliert.
8. **Bedienung**: Suchfeld oben in der Navigation (auch im mobilen Menü), Ergebnisseite «Suche» mit eigenem Suchfeld.

## Konsequenzen
- Bei sehr grossen Mandanten braucht es Trigramm-Indizes (`pg_trgm`) oder Volltext.
- Dokumente und Zeiteinträge werden nicht durchsucht.
