# ADR 0002: Portable lokale Laufzeitumgebung

Status: angenommen (Meilenstein 1)

## Kontext
Auf dem Entwicklungsrechner fehlten Node.js, Docker und PostgreSQL. Die Arbeit war auf den Projektordner beschränkt (keine systemweiten Installationen).

## Entscheidung
- `flowera.cmd` lädt Node.js 24 LTS portabel nach `.tools/` (SHA-256 gegen `SHASUMS256.txt` von nodejs.org geprüft) und installiert pnpm dort
- PostgreSQL 18 läuft eingebettet über das npm-Paket `embedded-postgres` (offizielle Binärdateien, Daten in `.tools/pgdata`, nur `127.0.0.1`, scram-sha-256)
- Docker Compose bleibt als gleichwertiger Weg (`DB_MODE=external`) vorbereitet

## Konsequenzen
Start ohne Administratorrechte und ohne Docker. Nachteil: Der Ordner liegt in OneDrive (Dateisperren, Synchronisation der Datenbankdateien), siehe SETUP.md. Für Staging und Produktion ist PostgreSQL als verwalteter Dienst oder Container vorgesehen.
