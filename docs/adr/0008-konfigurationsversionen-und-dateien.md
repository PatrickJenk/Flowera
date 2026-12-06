# ADR 0008 | Versionierte Mandantenkonfiguration und Logos

Status: angenommen (Meilenstein 3, 2026-12-06)

## Kontext
Laut Masterplan werden Konfigurationsänderungen versioniert, protokolliert und mit einer Vorschau bestätigt. Flowera Studio änderte Name, Farbe und Module bisher direkt. Logos konnten noch nicht hinterlegt werden.

## Entscheidungen
1. **Umfang der Konfiguration:** Name, Markenfarbe, aktive Fachmodule und Logo. Der Betriebsstatus (aktiv oder gesperrt) ist eine Betriebsentscheidung. Er wird protokolliert, aber nicht versioniert.
2. **Jede wirksame Änderung erzeugt eine Version.** Das gilt auch für Einzeländerungen (Modul-Schalter, Stammdaten). Die Historie ist damit lückenlos.
   - Versionen sind unveränderlich. Die Kontrollebene hat nur `SELECT` und `INSERT`, die Datenebene keinen Zugriff.
   - Die Ausgangsversion für bestehende Mandanten legt die Migration 0004 an.
3. **Vorschau ist zustandslos.** Der Entwurf lebt im Browser. Die API berechnet Unterschiede und prüft die vollständige Modulmenge (`registry.checkModuleSet`) und die Logo-Zugehörigkeit.
   - Serverseitige Entwürfe würden zusätzliche Zustände, Sperren und Aufräumarbeiten erfordern, ohne Mehrwert im MVP.
4. **Optimistische Sperre:** Veröffentlichen und Zurücksetzen verlangen die erwartete aktuelle Version. Weicht sie ab, kommt 409 `CONFIG_VERSION_CONFLICT`. Zusätzlich serialisiert `SELECT … FOR UPDATE` auf dem Mandanten parallele Änderungen.
5. **Rücksetzen erzeugt eine neue Version** mit dem Inhalt der alten. Die Historie bleibt linear. Fachdaten werden nie gelöscht, deaktivierte Module sperren nur den Zugriff.
6. **Logos:**
   - Speicherung in PostgreSQL (`bytea`, höchstens 256 KB), Typ über die Dateisignatur geprüft.
   - Nur PNG, JPEG und WebP. SVG ist ausgeschlossen, weil es Skripte enthalten kann.
   - Auslieferung mit `nosniff` und `Content-Security-Policy: default-src 'none'; sandbox`.
   - Mitglieder lesen das Logo über die Datenebene (RLS).
   - Ein zusammengesetzter Fremdschlüssel `tenants(id, logo_asset_id) → tenant_assets(tenant_id, id)` verhindert fremde Logos.

## Konsequenzen
- Für grössere Dokumente (Phase 3 und später) ist ein Objektspeicher mit Virenprüfung nötig. `tenant_assets` ist bewusst auf Logos beschränkt (CHECK `kind = 'logo'`).
- Hochgeladene, nicht verwendete Logos bleiben gespeichert. Sie sind klein und dienen als Nachweis. Ein Aufräumen kann später folgen.
