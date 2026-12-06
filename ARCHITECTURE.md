# Architektur

Grundlage: [docs/Systemarchitektur.md](docs/Systemarchitektur.md) (ADR 001). Mit Meilenstein 1 ist sie umgesetzt und in [docs/adr](docs/adr) konkretisiert.

## Überblick

```
Browser ──► Next.js (apps/web, :3000)
              │  Server Components lesen über die API (Cookie weitergereicht)
              │  /api/* wird per Rewrite an die API weitergeleitet (gleicher Origin)
              ▼
            NestJS API (apps/api, :4000, /api/v1)
              │  AccessGuard: Session → Mitgliedschaft → Modul → Berechtigung
              ├──► PlatformDb  (Rolle flowera_platform)  Identität, Sessions, Mandanten, Module
              └──► TenantDb    (Rolle flowera_app)       Fachdaten, nur mit Mandantenkontext (RLS)
                     ▼
                  PostgreSQL 18
```

Modularer Monolith: ein API-Prozess, ein Web-Prozess, eine Datenbank. Keine Microservices.

## Produktbereiche im Code

| Bereich | Stand |
| --- | --- |
| Flowera Core | Mandanten, Benutzer, Mitgliedschaften, Rollen, Audit Log, Dashboard, Module Registry |
| Flowera Studio | `/studio`: Mandanten erstellen (aus Vorlage), Module, Branding, Benutzer, Sperren |
| Kundenportal | `/t/<slug>`: Dashboard, Kontakte, Benutzer, Rollen, Audit Log |
| Flowera Connect / Cloud | Noch nicht begonnen |

## Pakete

| Paket | Inhalt |
| --- | --- |
| `packages/contracts` | Zod-Schemas und Typen für alle API-Ein- und Ausgaben. Die API validiert damit, die OpenAPI wird daraus erzeugt |
| `packages/module-registry` | Modul-Manifeste (ID, Version, Kategorie, Status, Abhängigkeiten, Berechtigungen, Navigation, API-Routen, Datenmodelle), Branchenvorlagen, Prüfung auf Zyklen |
| `packages/ui` | Design Tokens (aus `assets/03_Digital/Design_Tokens.css`) und React-Komponenten |

## Mandantentrennung (mehrschichtig)

1. **Routing:** Mandantenrouten enthalten den Kurznamen (`/t/:slug`). Der Mandant wird *nie* aus dem Request übernommen, sondern über eine aktive Mitgliedschaft des angemeldeten Benutzers aufgelöst. Ein fremder und ein unbekannter Mandant liefern dieselbe Antwort (403).
2. **Zugriffskontrolle:** Ein globaler `AccessGuard` verlangt für jede Route eine Regel (`@Public`, `@Authenticated`, `@PlatformAdmin`, `@TenantAccess(permission)`). Fehlt sie, wird der Zugriff verweigert (fail closed). `@TenantAccess` leitet das Modul aus der Berechtigung ab. Ein Modul kann deshalb nicht versehentlich ungeprüft bleiben.
3. **Datenbank:** Row Level Security auf allen Tabellen. Die Laufzeitrolle `flowera_app` sieht nur Zeilen mit `tenant_id = current_setting('app.tenant_id')`. Der Wert wird transaktionslokal gesetzt (`set_config(..., true)`), bei gepoolten Verbindungen also automatisch zurückgesetzt.
4. **Referenzen:** Zusammengesetzte Fremdschlüssel `(tenant_id, id)` verhindern Verweise über Mandantengrenzen, auch für die Eigentümerrolle.
5. **Kontroll- und Datenebene:** Die Rolle `flowera_platform` (Login, Studio) hat in der Datenbank keinerlei Rechte auf Fachtabellen. Flowera Studio kann Kundendaten deshalb technisch nicht lesen.

## Module

Die Registry ist die einzige Quelle für Module, Berechtigungen und Navigation. Pro Mandant speichert `tenant_modules` den Aktivierungsstatus. Ein Deaktivieren sperrt API und Navigation, löscht aber keine Daten. Module mit Status `planned` (Projekte, Zeiterfassung, Anlagen, Instandhaltung) sind registriert, aber nicht aktivierbar. Vorlagen aktivieren nur verfügbare Module und melden die übrigen.

Konfigurationsmodell (gemäss Masterplan): globale Moduldefinition → versionierte Branchenvorlage → Mandantenkonfiguration. Benutzerpräferenzen und versionierte Konfigurationsstände sind noch nicht umgesetzt.

## Authentifizierung

- OIDC Authorization Code Flow mit PKCE, state und nonce (`openid-client`). Benutzer werden nicht selbst registriert, sondern in Studio angelegt.
- Session: zufälliges 256-Bit-Token im HttpOnly-Cookie (`SameSite=Lax`, `Secure` + `__Host-` Präfix unter HTTPS). In der Datenbank liegt nur der SHA-256-Hash. Absolute Laufzeit 12 h, Inaktivität 2 h, serverseitig widerrufbar.
- Lokaler Testmodus nur bei `NODE_ENV=development|test`, `FLOWERA_DEV_AUTH=enabled` und Loopback-Bindung.

## Datenmodell (Meilenstein 1)

`users`, `sessions`, `tenants`, `roles`, `memberships`, `tenant_modules`, `audit_events`, `contacts`. Alle Zeiten werden als `timestamptz` in UTC gespeichert und in Europe/Zurich angezeigt. Abweichungen von ADR 001 sind in [ADR 0004](docs/adr/0004-rollen-und-berechtigungen.md) beschrieben (Berechtigungen als Liste an der Rolle statt eigener Tabelle).

## Frontend

Next.js App Router. Lesende Daten holen Server Components (kein Datenleck in den Client-Bundles), Mutationen laufen über Client Components per `fetch` auf denselben Origin. Tailwind CSS 4 mit semantischen Tokens (Dark Mode vorbereitet über `[data-theme]`), Inter selbst gehostet (kein Google-Fonts-Abruf), Logos aus `assets/`.
