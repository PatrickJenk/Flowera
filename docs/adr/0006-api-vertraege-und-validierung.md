# ADR 0006: Gemeinsame API-Verträge mit Zod

Status: angenommen (Meilenstein 1)

## Entscheidung
`packages/contracts` enthält Zod-Schemas für alle Eingaben. Die API validiert mit `ZodPipe` und erzeugt OpenAPI-Schemas daraus (`z.toJSONSchema`). Das Frontend nutzt dieselben Typen. Fehlerformat: `{ code, message, requestId, fields? }`.

## Konsequenzen
Ein Vertrag statt doppelter DTO-Klassen. `class-validator` wird nicht verwendet.
