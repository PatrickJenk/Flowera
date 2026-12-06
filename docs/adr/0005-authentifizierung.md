# ADR 0005: Authentifizierung über OIDC und lokaler Testmodus

Status: angenommen (Meilenstein 1)

## Kontext
CLAUDE.md: etablierter OIDC-Provider, keine eigene Passwort-Kryptografie, lokaler Mock nur hinter explizitem Entwicklungsschalter, sonst fail closed. Der Master-Prompt fordert «sichere Passwortverwaltung». Das wird so ausgelegt, dass der Identity Provider die Passwörter verwaltet.

## Entscheidung
- OIDC Authorization Code Flow mit PKCE (`openid-client`), E-Mail aus ID-Token oder Userinfo
- Verknüpfung: `issuer + subject`; erstmalig über bestätigte E-Mail eines in Studio angelegten Benutzers; keine Selbstregistrierung (Managed ERP)
- Serverseitige Sessions mit Hash-gespeichertem Zufallstoken statt JWT im Browser (sofortiger Widerruf möglich)
- Testmodus `POST /auth/dev-login` nur mit `NODE_ENV=development|test`, `FLOWERA_DEV_AUTH=enabled` und Loopback-Bindung. Ohne `NODE_ENV` gilt Produktion

## Konsequenzen
Für Pilotkunden muss ein OIDC-Provider gewählt werden (offene Entscheidung). MFA wird beim Provider erzwungen.
