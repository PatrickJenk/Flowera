# API

REST unter `/api/v1`. Die OpenAPI-Spezifikation wird aus den Controllern und Zod-Verträgen erzeugt:
- Swagger UI: http://127.0.0.1:4000/api/docs (nur ausserhalb der Produktion)
- JSON: http://127.0.0.1:4000/api/docs/openapi.json

## Grundsätze

- **Authentifizierung:** Session-Cookie (`flowera_session`, unter HTTPS `__Host-flowera_session`)
- **CSRF:** POST/PUT/PATCH/DELETE nur mit `Origin` = Web-Origin
- **Mandant:** Pfad `/t/{slug}`; Zugriff nur mit aktiver Mitgliedschaft, sonst `403 FORBIDDEN` (gleich für unbekannte Mandanten)
- **Fehler:** `{ "code": "...", "message": "...", "requestId": "...", "fields": { "feld": "Meldung" } }`
- **Request-ID:** Header `x-request-id` in jeder Antwort
- **Pagination:** `page` (ab 1), `pageSize` (max. 100). Antwort `{ items, total, page, pageSize }`

| Code | Bedeutung |
| --- | --- |
| 400 `VALIDATION_FAILED` | Eingaben ungültig, Details in `fields` |
| 401 `UNAUTHENTICATED` | Keine gültige Session |
| 403 `FORBIDDEN` / `MODULE_DISABLED` / `TENANT_SUSPENDED` / `PRIVILEGE_ESCALATION` / `CSRF_REJECTED` | Zugriff verweigert |
| 404 `NOT_FOUND` | Nicht vorhanden oder nicht sichtbar |
| 409 `DUPLICATE` / `SLUG_TAKEN` / `MODULE_*` / `ROLE_IN_USE` / `CONTACT_IN_USE` / `LAST_ADMIN` | Konflikt |
| 422 `UNPROCESSABLE` | Fachlich unzulässig (z. B. Firma eines anderen Mandanten) |
| 429 `RATE_LIMITED` | Zu viele Anfragen |

## Endpunkte

| Methode | Pfad | Zugriff |
| --- | --- | --- |
| GET | `/health` | öffentlich |
| GET | `/auth/options` | öffentlich |
| POST | `/auth/dev-login` | nur lokaler Testmodus |
| GET | `/auth/oidc/login`, `/auth/oidc/callback` | öffentlich (OIDC) |
| POST | `/auth/logout` | öffentlich |
| GET | `/auth/me` | angemeldet |
| GET | `/studio/modules` | Plattform-Admin |
| GET, POST | `/studio/tenants` | Plattform-Admin |
| GET, PATCH | `/studio/tenants/{id}` | Plattform-Admin |
| PUT | `/studio/tenants/{id}/modules/{moduleKey}` | Plattform-Admin |
| POST | `/studio/tenants/{id}/members` | Plattform-Admin |
| PATCH | `/studio/tenants/{id}/members/{membershipId}` | Plattform-Admin |
| GET | `/t/{slug}/context`, `/t/{slug}/dashboard` | Mitglied |
| GET | `/t/{slug}/members` | `core.members.read` |
| PATCH | `/t/{slug}/members/{id}` | `core.members.manage` |
| GET | `/t/{slug}/roles`, `/t/{slug}/permissions` | `core.roles.read` |
| POST, PATCH, DELETE | `/t/{slug}/roles[/{id}]` | `core.roles.manage` |
| GET | `/t/{slug}/audit-events` | `core.audit.read` |
| GET | `/t/{slug}/contacts[/{id}]` | `contacts.read` + Modul aktiv |
| POST, PATCH | `/t/{slug}/contacts[/{id}]` | `contacts.write` + Modul aktiv |
| DELETE | `/t/{slug}/contacts/{id}` | `contacts.delete` + Modul aktiv |

Kontakte: Query `q` (Name, E-Mail, Ort), `type` (`person`, `company`), `sort` (`name`, `-name`, `createdAt`, `-createdAt`).
