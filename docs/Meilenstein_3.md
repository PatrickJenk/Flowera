# Meilenstein 3 | Konfigurationsversionen, Logo und Entra ID

## Plan
1. **Konfigurationsversionen** für Mandanten in Flowera Studio:
   - Eine Mandantenkonfiguration umfasst Name, Markenfarbe, aktive Module und Logo.
   - Jede veröffentlichte Änderung erzeugt eine neue, unveränderliche Version mit Notiz, Person und Zeitpunkt. Das gilt auch für Einzeländerungen, etwa ein Modul ein- oder ausschalten.
   - Vorschau: Unterschiede zur aktuellen Version und Prüfung der Modulabhängigkeiten vor dem Veröffentlichen.
   - Rücksetzen: Eine frühere Version wird nach einer Vorschau als neue Version veröffentlicht. Die Historie bleibt linear und vollständig.
   - Gleichzeitige Änderungen: Veröffentlichen verlangt die erwartete aktuelle Versionsnummer, sonst kommt 409.
2. **Logo-Upload** pro Mandant:
   - Formate PNG, JPEG oder WebP, höchstens 256 KB.
   - Der Typ wird über die Dateisignatur geprüft. SVG ist wegen Skriptrisiken ausgeschlossen.
   - Das Logo wird im Kundenportal angezeigt.
3. **Entra ID**:
   - Anleitung zur Einrichtung (App-Registrierung, Redirect URI, Claims).
   - Konfigurierbarer Claim für die E-Mail-Bestätigung.
   - Optionale MFA-Prüfung (`amr`) für Plattform-Administratoren.
4. Tests, Dokumentation, Commit und Push

## Annahmen
- Der Mandantenstatus (aktiv oder gesperrt) ist eine Betriebsentscheidung und keine Konfiguration. Er wird nicht versioniert, aber weiterhin protokolliert.
- Logos liegen in PostgreSQL (`bytea`). Für wenige kleine Dateien ist das einfacher als ein Objektspeicher. Ein Objektspeicher ist erst für Dokumente nötig.
- Entra ID liefert `email_verified` nicht standardmässig. Der verwendete Claim ist deshalb konfigurierbar, z. B. `xms_edov`. Die tatsächlichen Claims sind beim Pilotmandanten mit echten Tokens zu prüfen. Ohne Zugang zu einem Entra Mandanten wird nur gegen den lokalen OIDC Testprovider getestet.
- MFA wird primär über Conditional Access in Entra ID erzwungen. Die `amr`-Prüfung in Flowera ist eine zusätzliche Absicherung und nur aktiv, wenn sie konfiguriert ist.

## Dateien
`packages/module-registry` (Prüfung einer Modulmenge), `packages/contracts/src/config.ts`, Migration `0004_config_versions_assets`, `apps/api/src/studio/*`, `apps/api/src/tenant/*`, `apps/api/src/common/assets.ts`, `apps/api/src/auth/*`, `apps/api/src/config.ts`, `apps/web/src/app/studio/mandanten/[id]/*`, `apps/web/src/components/app-shell.tsx`, `docs/ENTRA_ID.md`, Tests

## Ergebnis
Alle Kriterien erfüllt und getestet. Ausnahme ist der Test gegen einen echten Entra Mandanten (siehe TESTING.md).

## Akzeptanzkriterien
| ID | Kriterium |
| --- | --- |
| K1 | Jede Konfigurationsänderung erzeugt eine Version mit Audit Eintrag. Die Versionen sind unveränderlich (Datenbank-Grants). |
| K2 | Die Vorschau zeigt Unterschiede und blockiert ungültige Modulkombinationen. |
| K3 | Rücksetzen auf eine frühere Version stellt Name, Farbe, Module und Logo wieder her. Fachdaten bleiben erhalten. |
| K4 | Eine veraltete erwartete Version führt zu 409. Es gibt keinen stillen Überschreibvorgang. |
| L1 | Ungültige oder zu grosse Dateien werden abgelehnt. Ein Logo ist nur für Mitglieder des Mandanten abrufbar. |
| E1 | Plattform-Administratoren ohne geforderten `amr`-Wert werden abgewiesen, wenn die Prüfung aktiv ist. Der Vorgang wird protokolliert. |
| Q | Lint, Typecheck, Tests, Build und E2E laufen. Die Ergebnisse stehen in TESTING.md. |
