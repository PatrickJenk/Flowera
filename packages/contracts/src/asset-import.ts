import { z } from 'zod';
import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS, type AssetStatus, type AssetType } from './assets.js';

/** Grenzen des CSV-Imports (ADR 0016). */
export const ASSET_IMPORT_MAX_ROWS = 1000;
export const ASSET_IMPORT_MAX_CHARS = 200_000;

/** Spalten der Importvorlage; Kopfzeile in dieser Schreibweise (Gross-/Kleinschreibung egal). */
export const ASSET_IMPORT_COLUMNS = [
  { key: 'number', header: 'Nummer', required: true },
  { key: 'name', header: 'Name', required: true },
  { key: 'type', header: 'Typ', required: true },
  { key: 'status', header: 'Status', required: false },
  { key: 'parent', header: 'Übergeordnete Nummer', required: false },
  { key: 'street', header: 'Strasse', required: false },
  { key: 'postalCode', header: 'PLZ', required: false },
  { key: 'city', header: 'Ort', required: false },
  { key: 'latitude', header: 'Breite', required: false },
  { key: 'longitude', header: 'Länge', required: false },
  { key: 'commissionedOn', header: 'Inbetriebnahme', required: false },
  { key: 'manufacturer', header: 'Hersteller', required: false },
  { key: 'model', header: 'Modell', required: false },
  { key: 'serialNumber', header: 'Seriennummer', required: false },
  { key: 'notes', header: 'Bemerkungen', required: false },
] as const;
export type AssetImportColumn = (typeof ASSET_IMPORT_COLUMNS)[number]['key'];

export const assetImportSchema = z.object({
  csv: z
    .string()
    .min(1, 'Datei ist leer')
    .max(ASSET_IMPORT_MAX_CHARS, `Datei ist zu gross (höchstens ${ASSET_IMPORT_MAX_CHARS.toLocaleString('de-CH')} Zeichen)`),
  /** `true`: nur prüfen, nichts speichern. */
  dryRun: z.boolean().default(true),
});
export type AssetImportInput = z.input<typeof assetImportSchema>;

export interface AssetImportRow {
  /** Zeilennummer in der Datei (Kopfzeile = 1). */
  line: number;
  number: string;
  name: string;
  parent: string | null;
  errors: string[];
}

export interface AssetImportResult {
  /** Fehler der ganzen Datei (Kopfzeile, Grösse). */
  fileErrors: string[];
  rows: AssetImportRow[];
  /** Keine Datei- und keine Zeilenfehler. */
  valid: boolean;
  /** Angelegte Anlagen (0 bei Prüfung oder Fehlern). */
  created: number;
}

/**
 * Liest CSV nach RFC 4180 mit Semikolon oder Komma (aus der Kopfzeile erkannt),
 * Anführungszeichen, CRLF oder LF und optionalem BOM. Leere Zeilen werden übersprungen;
 * jede Zeile behält ihre Zeilennummer in der Datei.
 */
export function parseCsv(input: string): Array<{ line: number; cells: string[] }> {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let rowStart = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== '')) rows.push({ line: rowStart, cells });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        if (char === '\n') line++;
        cell += char;
      }
    } else if (char === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (char === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRow();
      line++;
      rowStart = line;
    } else {
      cell += char;
    }
  }
  if (cell !== '' || cells.length > 0) endRow();
  return rows;
}

const normalize = (value: string) => value.trim().toLowerCase().replaceAll('_', ' ');

/** Typ aus Schlüssel («transformer_station») oder Bezeichnung («Trafostation»). */
export function parseAssetType(value: string): AssetType | null {
  const wanted = normalize(value);
  const match = (Object.entries(ASSET_TYPE_LABELS) as Array<[AssetType, string]>).find(
    ([key, label]) => normalize(key) === wanted || normalize(label) === wanted,
  );
  return match?.[0] ?? null;
}

/** Status aus Schlüssel oder Bezeichnung; leer = «In Betrieb». */
export function parseAssetStatus(value: string): AssetStatus | null {
  if (value.trim() === '') return 'in_operation';
  const wanted = normalize(value);
  const match = (Object.entries(ASSET_STATUS_LABELS) as Array<[AssetStatus, string]>).find(
    ([key, label]) => normalize(key) === wanted || normalize(label) === wanted,
  );
  return match?.[0] ?? null;
}

/** Datum als «TT.MM.JJJJ» oder «JJJJ-MM-TT»; leer = null; ungültig = undefined. */
export function parseSwissDate(value: string): string | null | undefined {
  const text = value.trim();
  if (text === '') return null;
  const swiss = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  const iso = swiss ? `${swiss[3]}-${swiss[2]!.padStart(2, '0')}-${swiss[1]!.padStart(2, '0')}` : text;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
}
