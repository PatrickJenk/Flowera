# Anmeldung mit Microsoft Entra ID

Flowera meldet Personen über OpenID Connect an (Authorization Code mit PKCE, siehe ADR 0005). Für den Pilot ist Microsoft Entra ID vorgesehen (Entscheid vom 2026-12-06). Diese Anleitung beschreibt die Einrichtung.

> **Stand:** Die Anbindung ist gegen einen lokalen OpenID Provider getestet (`apps/api/test/oidc.test.ts`). Ein Test mit einem echten Entra Mandanten steht noch aus. Die mit «prüfen» markierten Punkte gehören deshalb vor dem Pilot mit echten Tokens bestätigt.

## 1. App-Registrierung (Entra Admin Center)

1. **App-Registrierungen → Neue Registrierung**:
   - Name: z. B. `Flowera (lokal)`
   - Unterstützte Kontotypen: **nur Konten in diesem Organisationsverzeichnis** (ein Mandant)
   - Umleitungs-URI, Plattform **Web**: `http://localhost:3000/api/v1/auth/oidc/callback`. In der Produktion ist es die HTTPS-Adresse der Weboberfläche mit demselben Pfad.
2. **Zertifikate & Geheimnisse → Neuer geheimer Clientschlüssel**:
   - Der Wert wird nur einmal angezeigt.
   - Er gehört ausschliesslich in `.env` bzw. in den Secret-Speicher der Zielumgebung und nie ins Repository.
3. **Tokenkonfiguration → Optionalen Anspruch hinzufügen → ID**:
   - `email` hinzufügen.
   - Für die Erstverknüpfung über eine bestätigte E-Mail-Domäne zusätzlich `xms_edov` hinzufügen (prüfen).
4. **API-Berechtigungen**: `openid`, `profile`, `email` (Microsoft Graph, delegiert). Flowera fordert genau diese Scopes an.

## 2. Konfiguration in Flowera (`.env`)

```dotenv
OIDC_ISSUER=https://login.microsoftonline.com/<Verzeichnis-ID>/v2.0
OIDC_CLIENT_ID=<Anwendungs-ID>
OIDC_CLIENT_SECRET=<geheimer Clientschlüssel>
# Entra ID liefert email_verified in der Regel nicht; Domänenbestätigung über xms_edov (prüfen)
OIDC_EMAIL_VERIFIED_CLAIM=xms_edov
# Optional, siehe Abschnitt 4
OIDC_ADMIN_REQUIRED_AMR=
```

- Der Issuer muss die mandantenspezifische Adresse mit der Verzeichnis-ID sein, nicht `common` oder `organizations`. Flowera prüft den Issuer im ID Token exakt.
- In der Produktion verlangt die API OIDC und HTTPS. Der lokale Testmodus ist dort ausgeschlossen (fail closed).

## 3. Wie Konten verknüpft werden

Flowera kennt keine Selbstregistrierung. Personen werden in Flowera Studio als Mitglieder angelegt. Bei der ersten Anmeldung gilt:

1. Ist die Identität (`iss` + `sub`) bereits verknüpft, erfolgt die Anmeldung.
2. Sonst wird über die E-Mail-Adresse verknüpft. Dafür muss der konfigurierte Claim (`OIDC_EMAIL_VERIFIED_CLAIM`) wahr sein, und das Flowera-Konto darf noch nicht verknüpft sein.
3. Andernfalls wird die Anmeldung abgelehnt (`/login?fehler=unbekannt`) und protokolliert.

Fehlt der Claim im Token, ist keine Erstverknüpfung möglich. Das ist sicherer, als unbestätigten Adressen zu vertrauen. Eine Verknüpfung durch die Administration (ohne E-Mail-Claim) steht im Backlog.

## 4. Mehrstufige Authentifizierung (MFA)

- **Primär:** MFA in Entra ID per Conditional Access für die Flowera-Anwendung erzwingen, mindestens für Administratoren. Conditional Access ist ein lizenzpflichtiges Entra-Feature. Flowera richtet keine kostenpflichtigen Dienste ein, das entscheidet der Kunde.
- **Zusätzlich in Flowera (optional):**
  - Mit `OIDC_ADMIN_REQUIRED_AMR=mfa` müssen Plattform-Administratoren (Flowera Studio) den Wert `mfa` im Claim `amr` des ID Tokens haben.
  - Sonst wird die Anmeldung abgelehnt (`/login?fehler=mfa`) und im Plattform-Audit protokolliert.
  - Ob und mit welchen Werten Entra ID `amr` im ID Token liefert, ist mit einem Testkonto zu **prüfen**, bevor die Einstellung aktiviert wird.

## 5. Checkliste vor dem Pilot

- [ ] Anmeldung mit einem Testkonto des Pilotmandanten, Claims im ID Token prüfen (`email`, `xms_edov`, `amr`)
- [ ] Redirect URI der Zielumgebung (HTTPS) eingetragen
- [ ] Ablaufdatum des Clientschlüssels dokumentiert, Erneuerung geplant
- [ ] Conditional Access mit MFA für Administratoren aktiv
- [ ] `FLOWERA_DEV_AUTH` in der Zielumgebung nicht gesetzt
