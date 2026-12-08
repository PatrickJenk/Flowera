# Sicherheit

Arbeitsstand Meilenstein 1. Das ist keine Compliance-Zertifizierung. **Vor einem Produktivbetrieb sind ein Security Review und ein Restore-Test erforderlich** ([docs/Security_und_Datenschutz.md](docs/Security_und_Datenschutz.md)).

## Umgesetzte Kontrollen

| Bereich | Umsetzung | Test |
| --- | --- | --- |
| Authentifizierung | OIDC (PKCE, state, nonce, `email_verified`), keine eigene Passwortspeicherung | `oidc.test.ts` |
| Testmodus | Nur Entwicklung/Test, Loopback, sonst Startabbruch; Endpunkt liefert sonst 404 | `config.test.ts`, `oidc.test.ts` |
| Sessions | Zufallstoken, nur Hash gespeichert, HttpOnly, SameSite=Lax, Ablauf, Inaktivität, Widerruf beim Abmelden | `api-isolation.test.ts` |
| Autorisierung | Globaler Guard, fail closed, Berechtigung + Modulstatus pro Route | `api-*.test.ts` |
| Rechteausweitung | Vergabe nur von eigenen Berechtigungen; eigene Rolle/Mitgliedschaft nicht änderbar; letzter Admin geschützt; Systemrollen unveränderlich | `api-admin.test.ts` |
| Mandantentrennung | Mitgliedschaftsprüfung, RLS, zusammengesetzte Fremdschlüssel, getrennte DB-Rollen | `rls.test.ts`, `api-isolation.test.ts`, E2E |
| Support-Zugriff | Studio-Rolle hat keinen DB-Zugriff auf Fachdaten | `rls.test.ts`, `api-isolation.test.ts` |
| Eingaben | Zod-Validierung aller Bodies, Queries und IDs; Prisma mit parametrisierten Abfragen | `api-*.test.ts` |
| CSRF | Origin-Prüfung für alle zustandsändernden Anfragen + SameSite-Cookies | `api-isolation.test.ts` |
| XSS | React-Escaping, kein `dangerouslySetInnerHTML`, CSP, `X-Content-Type-Options` | – |
| Rate Limiting | Global 300/min, Anmeldung 10/min pro IP | `api-isolation.test.ts` |
| Audit | Unveränderlich (nur INSERT/SELECT), Akteur, Mandant, Aktion, Objekt, Ergebnis, Request-ID; keine Inhalte/Personendaten | `rls.test.ts`, `api-*.test.ts` |
| Fehler | Einheitliches Format, keine Stacktraces nach aussen, Logs ohne Eingabedaten | – |
| Secrets | Keine Secrets im Repository; `.env` lokal generiert und ignoriert | – |
| Container | Laufzeit als Benutzer `node`, nur Produktionsabhängigkeiten, `read_only`, `cap_drop: ALL`, `no-new-privileges`; Migration mit Eigentümerrolle getrennt von API und Web; Web nur auf Loopback veröffentlicht; `/api`-Weiterleitung nur an konfiguriertes Ziel | `pnpm smoke:prod`, CI |
| Abhängigkeiten | `pnpm audit` ohne Befund (Override für `effect` wegen GHSA-7589-6fvf-x4pw); Build-Skripte nur per Freigabe (`allowBuilds`), Telemetrie-Skript `@scarf/scarf` blockiert | – |

## Bekannte Lücken und offene Punkte

- **MFA:** wird vom OIDC-Provider erwartet. Eine Prüfung von `amr`/`acr` für Administratoren ist noch nicht umgesetzt.
- **CSP:** `script-src 'unsafe-inline'`, weil Next.js Inline-Skripte braucht. Eine Nonce-basierte CSP ist offen.
- **Rate Limiting** im Speicher (pro Prozess). Für mehrere Instanzen braucht es einen gemeinsamen Speicher (z. B. Redis).
- **Benutzersperre:** Status von Benutzer, Mitgliedschaft und Mandant wird bei jedem Request geprüft, Sperren wirken sofort. Eine Oberfläche für globale Benutzersperren (über alle Mandanten) fehlt noch.
- **Audit bei Lesezugriffen** auf Personendaten ist nicht umgesetzt (nur Änderungen und verweigerte Zugriffe).
- **Backups und Restore** sind nur lokal umgesetzt (ADR 0011, protokollierter Restore-Test). Für den Betrieb fehlen verschlüsselte, automatische Sicherungen und Aufbewahrungsfristen (Phase Cloud).
- **CSV-Exporte** prüfen Rechte und Mandant, schützen vor Formel-Injektion und werden protokolliert.
- **TLS:** lokal HTTP. In Produktion erzwingt die Konfiguration HTTPS (`WEB_ORIGIN`). Die TLS-Terminierung erfolgt am Reverse Proxy.
- **RLS ohne FORCE:** Die Eigentümerrolle (nur Migrationen und Seeds) umgeht RLS. Laufzeitrollen sind nachweislich keine Eigentümer.
- **Container-Images** werden in CI gebaut, aber nicht auf Schwachstellen gescannt und nicht signiert.
- **Kein automatisierter SAST/DAST-Scan.** CI-Vorlage enthält `pnpm audit`, wurde aber nicht ausgeführt.

## Meldung von Schwachstellen

Bis ein Prozess definiert ist: direkt an die Flowera Geschäftsleitung, nicht öffentlich.
