# ADR 0004: Rollen und Berechtigungen

Status: angenommen (Meilenstein 1)

## Kontext
ADR 001 nennt die Tabellen `Role` und `Permission`. Berechtigungen werden aber von Modulen definiert und sind versioniert.

## Entscheidung
- Berechtigungen sind Teil der Modul-Manifeste (`<modul>.<bereich>.<aktion>`), die Registry ist die einzige Quelle
- `roles.permissions` speichert eine Liste von Berechtigungsschlüsseln; keine eigene Permission-Tabelle
- Systemrollen je Mandant: Administration (`*`), Mitarbeit, Lesezugriff, nicht änderbar
- Eigene Rollen pro Mandant; nur bekannte Berechtigungen; `*` nicht vergebbar
- Schutz gegen Rechteausweitung: Wer Rollen oder Mitgliedschaften ändert, muss alle betroffenen Berechtigungen selbst besitzen. Die eigene Rolle und Mitgliedschaft sind nicht änderbar, mindestens eine aktive Administration bleibt erhalten (Advisory Lock pro Mandant)
- Plattform-Administration (`users.is_platform_admin`) ist von Mandantenrollen getrennt

## Konsequenzen
Neue Module bringen ihre Berechtigungen mit. Unbekannte Schlüssel in gespeicherten Rollen werden ignoriert, z. B. nach dem Entfernen eines Moduls.
