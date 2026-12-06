# Meilenstein 4 | Anlagenregister (F10, Energy MVP)

## Plan
1. Modul `assets` verfügbar machen:
   - Berechtigungen `assets.read`, `assets.write`, `assets.delete`
   - Navigation «Anlagen»
   - Systemrollen per additiver Migration erweitern
2. Migration `0005_assets`:
   - Tabelle `assets` mit Hierarchie über einen zusammengesetzten Fremdschlüssel auf den gleichen Mandanten
   - Trigger gegen Zyklen und für eine maximale Tiefe von 8
   - Koordinaten (WGS84) mit Wertebereichsprüfung
   - RLS und Grants nach Muster
3. API: Liste mit Suche und Filtern, Baumansicht, Detail mit Pfad und Unteranlagen, Erfassen, Bearbeiten inkl. Umhängen, Löschen mit Schutz bei Unteranlagen
4. Kundenportal:
   - Anlagenbaum und Liste
   - Detail mit Pfad (Breadcrumb), Unteranlagen und Standort
   - Erfassen direkt unter einer übergeordneten Anlage
5. Demodaten (synthetisch), Tests, Dokumentation (ADR 0009 PostGIS), Commit und Push

## Annahmen
- **PostGIS** ist in der eingebetteten Entwicklungsdatenbank nicht verfügbar. Geprüft: Das Verzeichnis der verfügbaren Erweiterungen enthält kein `postgis`.
  - Standorte werden deshalb als WGS84 Breite und Länge (`numeric(9,6)`) mit CHECK-Regeln gespeichert.
  - Die Umstellung auf `geography(Point, 4326)` ist als additive Migration vorbereitet (ADR 0009).
  - Schweizer Landeskoordinaten (LV95) folgen mit GIS.
- Anlagentypen:
  - Unterwerk, Trafostation, Transformator, Schaltanlage, Leitung, Kabel, PV-Anlage, Speicher, Sonstige
  - Status: geplant, in Betrieb, ausser Betrieb, stillgelegt
  - Fachliche Kataloge (z. B. Spannungsebenen) folgen nach fachlicher Validierung.
- Keine technischen Messwerte, keine Steuerung und keine SCADA-Anbindung (CLAUDE.md).
- Anlagennummern werden manuell erfasst und sind pro Mandant eindeutig.

## Dateien
`packages/module-registry` (Modul verfügbar), `packages/contracts/src/assets.ts`, Migration `0005_assets`, `apps/api/src/assets/*`, `apps/api/src/demo-data.ts`, `apps/api/src/tenancy/provision.ts`, `apps/web/src/app/t/[slug]/anlagen/*`, `apps/web/src/components/asset-form.tsx`, `apps/web/src/lib/assets.ts`, Tests, ADR 0009

## Ergebnis
Alle Kriterien erfüllt und getestet (siehe TESTING.md). PostGIS und Kartenansicht sind bewusst zurückgestellt (ADR 0009).

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| F10.1 | Anlagen mit Hierarchie erfassen. Die übergeordnete Anlage muss im gleichen Mandanten liegen (API 422, Datenbank Fremdschlüssel). |
| F10.2 | Zyklen und zu tiefe Hierarchien werden in API und Datenbank abgelehnt. |
| F10.3 | Standort mit gültigen Koordinaten. Ungültige Werte werden abgelehnt. |
| F10.4 | Mandantentrennung über RLS und API getestet. Die Kontrollebene hat keinen Zugriff. |
| F10.5 | Anlagen mit Unteranlagen können nicht gelöscht werden (409). |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |
