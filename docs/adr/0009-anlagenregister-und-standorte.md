# ADR 0009 | Anlagenregister: Hierarchie und Standorte ohne PostGIS

Status: angenommen (Meilenstein 4, 2026-12-06)

## Kontext
Für das Energy MVP braucht es ein Anlagenregister (F10) mit Hierarchie (z. B. Unterwerk > Trafostation > Transformator) und Standort. Laut Roadmap war PostGIS zu evaluieren.

Die eingebettete Entwicklungsdatenbank (ADR 0002) enthält die Erweiterung `postgis` nicht. Geprüft wurde das über die Liste der verfügbaren Erweiterungen.

## Entscheidungen
1. **Standort ohne PostGIS:** Breite und Länge werden als WGS84 Dezimalgrad gespeichert (`numeric(9,6)`, etwa 0,1 m genau).
   - CHECK-Regeln prüfen den Wertebereich und dass beide Werte gemeinsam gesetzt sind.
   - Die API akzeptiert Komma und Punkt als Dezimaltrennzeichen.
   - Für Umkreissuche, Karten oder LV95 (EPSG:2056) wird PostGIS eingeführt. Das geschieht mit einer additiven Migration: Spalte `geography(Point, 4326)` aus den bestehenden Werten füllen und mit einem GiST-Index versehen.
   - Voraussetzung dafür ist eine Datenbank mit PostGIS, also Docker oder ein verwalteter Dienst. Die Betriebsfreigabe dafür steht aus.
2. **Hierarchie als Adjazenzliste** (`parent_id`):
   - Ein zusammengesetzter Fremdschlüssel `(tenant_id, parent_id) → assets(tenant_id, id)` verhindert übergeordnete Anlagen aus fremden Mandanten.
   - Ein Trigger verhindert Zyklen und begrenzt die Tiefe auf 8 Ebenen, inklusive Teilbaum beim Umhängen. Er gilt für alle Schreibwege, auch für die Eigentümerrolle.
   - Eine Advisory-Sperre pro Mandant serialisiert gleichzeitiges Umhängen. Ohne sie könnten zwei parallele Änderungen gemeinsam einen Zyklus bilden.
   - Die API prüft dasselbe vorab und liefert verständliche Meldungen (422).
   - Verworfen wurden `ltree` und Closure-Tabellen. Sie bringen bei der erwarteten Grösse (Hunderte bis wenige Tausend Anlagen pro Mandant) keinen Vorteil, machen das Umhängen aber aufwendiger.
3. **Löschen nur ohne Unteranlagen** (409 `ASSET_HAS_CHILDREN`). Das Datenbank-`ON DELETE RESTRICT` sichert das zusätzlich ab.
4. **Keine Karte im Kundenportal:** Externe Kartendienste (Tiles) übertragen Standortdaten an Dritte. Sie werden erst nach einer Datenschutzprüfung eingebunden.
5. **Keine Mess- oder Steuerdaten:** Das Register enthält Stammdaten, keine SCADA-Anbindung (CLAUDE.md).

## Konsequenzen
- Die Baumansicht lädt bis zu 2000 Anlagen auf einmal. Darüber zeigt sie einen Hinweis, und es sind Suche und Filter zu verwenden. Für grössere Netze ist ein schrittweises Laden nötig.
- Die Wartung (F11) kann Aufträge über einen zusammengesetzten Fremdschlüssel an Anlagen binden.
- Fachkataloge wie Spannungsebenen oder Leistungsklassen fehlen noch. Sie folgen nach fachlicher Validierung mit dem Pilotkunden.
