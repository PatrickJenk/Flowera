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
| GET | `/studio/tenants/{id}/config` | Plattform-Admin (aktuelle Konfiguration und Versionen) |
| POST | `/studio/tenants/{id}/config/preview` | Plattform-Admin |
| POST | `/studio/tenants/{id}/config` | Plattform-Admin (`expectedVersion` Pflicht, 409 `CONFIG_VERSION_CONFLICT`) |
| GET | `/studio/tenants/{id}/config/versions/{version}/preview` | Plattform-Admin |
| POST | `/studio/tenants/{id}/config/versions/{version}/restore` | Plattform-Admin |
| POST | `/studio/tenants/{id}/logo` | Plattform-Admin, Rohdaten `image/png`, `image/jpeg`, `image/webp` (≤ 256 KB) |
| GET | `/studio/tenants/{id}/assets/{assetId}` | Plattform-Admin |
| GET | `/t/{slug}/logo` | Mitglied |
| GET | `/t/{slug}/context`, `/t/{slug}/dashboard` | Mitglied |
| GET | `/t/{slug}/members` | `core.members.read` |
| PATCH | `/t/{slug}/members/{id}` | `core.members.manage` |
| GET | `/t/{slug}/roles`, `/t/{slug}/permissions` | `core.roles.read` |
| POST, PATCH, DELETE | `/t/{slug}/roles[/{id}]` | `core.roles.manage` |
| GET | `/t/{slug}/audit-events` | `core.audit.read` |
| GET | `/t/{slug}/contacts[/{id}]` | `contacts.read` + Modul aktiv |
| POST, PATCH | `/t/{slug}/contacts[/{id}]` | `contacts.write` + Modul aktiv |
| DELETE | `/t/{slug}/contacts/{id}` | `contacts.delete` + Modul aktiv |

| GET | `/t/{slug}/projects[/{id}]` | `projects.read` + Modul aktiv |
| POST, PATCH | `/t/{slug}/projects[/{id}]` | `projects.write` + Modul aktiv |
| DELETE | `/t/{slug}/projects/{id}` | `projects.delete` + Modul aktiv; 409 `PROJECT_IN_USE` bei erfasster Zeit oder Aufgaben |
| GET | `/t/{slug}/time-entries[/{id}]` | `time.entries.own` (eigene); `scope=all` zusätzlich `time.entries.read` oder `time.entries.approve` |
| GET | `/t/{slug}/time-entries/export?from&to[&scope&status&projectId]` | `time.entries.own`; CSV, höchstens 366 Tage, `scope=all` mit `time.entries.read` oder `time.entries.approve`, Audit `time.export` |
| POST, PATCH, DELETE | `/t/{slug}/time-entries[/{id}]` | `time.entries.own`, nur eigene Entwürfe oder zurückgewiesene Einträge |
| POST | `/t/{slug}/time-entries/{id}/submit` | `time.entries.own`, nur eigene |
| POST | `/t/{slug}/time-entries/{id}/approve`, `/reject` | `time.entries.approve`, nie eigene (403 `SELF_REVIEW`) |
| GET | `/t/{slug}/assets` | `assets.read` + Modul aktiv; Filter `q`, `type`, `status`, `parent` (`root` oder ID), `sort`, Seiten |
| GET | `/t/{slug}/assets/tree` | `assets.read`; alle Anlagen in Baumreihenfolge mit `depth` (höchstens 2000, sonst `truncated`) |
| GET | `/t/{slug}/assets/{id}` | `assets.read`; inkl. Pfad (`ancestors`) und Unteranlagen |
| POST, PATCH | `/t/{slug}/assets[/{id}]` | `assets.write`; 409 `ASSET_NUMBER_TAKEN`, 422 bei fremder oder unbekannter übergeordneter Anlage, Zyklus oder mehr als 8 Ebenen |
| DELETE | `/t/{slug}/assets/{id}` | `assets.delete`; 409 `ASSET_HAS_CHILDREN`, `ASSET_HAS_ORDERS` oder `ASSET_HAS_PLANS` |
| GET | `/t/{slug}/maintenance-orders` | `maintenance.read` + Modul aktiv; Filter `q` (auch Nummer «IH-12»), `status` (einzeln, `active`, `done`), `assetId`, `assignee=me`, `overdue=true`, `sort`, Seiten |
| GET | `/t/{slug}/maintenance-orders/export` | `maintenance.read`; CSV, Filter wie Liste, höchstens 10 000 Zeilen, Audit `maintenance.export` |
| GET | `/t/{slug}/maintenance-orders/{id}` | `maintenance.read` |
| POST | `/t/{slug}/maintenance-orders` | `maintenance.write`; Status `open` oder `planned`; 422 bei fremder Anlage oder Person |
| PATCH | `/t/{slug}/maintenance-orders/{id}` | `maintenance.write`; ohne Status; 409 `MAINTENANCE_FINAL` bei erledigten Aufträgen |
| POST | `/t/{slug}/maintenance-orders/{id}/status` | `maintenance.write`; `{ status, note }`, `note` Pflicht für `completed` und `cancelled`; 409 `MAINTENANCE_TRANSITION_INVALID`, `MAINTENANCE_STATUS_UNCHANGED`, `MAINTENANCE_FINAL` |
| DELETE | `/t/{slug}/maintenance-orders/{id}` | `maintenance.delete`; nur offene Aufträge (409 `MAINTENANCE_NOT_DELETABLE`) |
| GET | `/t/{slug}/maintenance-plans` | `maintenance.read`; Filter `q` (Titel, Anlage), `active`, `assetId`, Seiten; aktive Pläne zuerst nach nächster Fälligkeit |
| GET | `/t/{slug}/maintenance-plans/{id}` | `maintenance.read`; inkl. der letzten 20 Aufträge des Plans |
| POST, PATCH | `/t/{slug}/maintenance-plans[/{id}]` | `maintenance.write`; 422 bei fremder Anlage oder Person; neuer Rhythmus berechnet `nextDueDate` neu |
| POST | `/t/{slug}/maintenance-plans/generate` | `maintenance.write`; erzeugt Aufträge aller fälligen Pläne (mit Vorlauf); Antwort `{ created, waiting }` |
| POST | `/t/{slug}/maintenance-plans/{id}/generate` | `maintenance.write`; sofort, ohne Vorlauf; 409 `PLAN_ORDER_OPEN`, `PLAN_INACTIVE` |
| DELETE | `/t/{slug}/maintenance-plans/{id}` | `maintenance.delete`; 409 `PLAN_HAS_ORDERS` (stattdessen pausieren) |
| GET | `/t/{slug}/tasks` | `tasks.read` + Modul aktiv; Filter `q` (Titel, Beschreibung, Projekt), `status` (einzeln oder `active`), `assignee=me`, `projectId`, `overdue=true`, `sort` (`dueDate`, `priority`, `-createdAt`, `-completedAt`), Seiten |
| GET | `/t/{slug}/tasks/{id}` | `tasks.read` |
| POST | `/t/{slug}/tasks` | `tasks.write`; 422 bei fremdem Projekt oder fremder Person |
| PATCH | `/t/{slug}/tasks/{id}` | `tasks.write`; Angaben und `status`; «erledigt» setzt Zeitpunkt und Person; 409 `TASK_STATUS_UNCHANGED` |
| DELETE | `/t/{slug}/tasks/{id}` | `tasks.delete` |

Kontakte: Query `q` (Name, E-Mail, Ort), `type` (`person`, `company`), `sort` (`name`, `-name`, `createdAt`, `-createdAt`).

Projekte:
- Query: `q` (Nummer, Name, Kunde), `status`, `customerId`, `sort` (`number`, `name`, `createdAt`, jeweils mit `-` absteigend).
- Fehlercodes: `PROJECT_NUMBER_TAKEN` (409), `PROJECT_IN_USE` (409, Zeit erfasst), `PROJECT_OPEN_TIME` (409, Abschluss mit offenen Einreichungen).

Zeiteinträge:
- Query: `scope` (`mine`, `all`), `status`, `projectId`, `from`, `to` (YYYY-MM-DD).
- Die Antwort enthält `totalMinutes` über alle Treffer.
- Dauer in Minuten (1 bis 1440).
- Fehlercodes: `TIME_ENTRY_LOCKED` (409), `TIME_ENTRY_NOT_SUBMITTED` (409), 422 mit Feldfehlern für Projekt, Datum und Tageslimit.
