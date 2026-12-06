import type { Response } from 'express';

/**
 * CSV für Excel in der Schweiz: Semikolon, CRLF, UTF-8 mit BOM.
 * Texte, die Excel als Formel deuten würde (= + - @ Tab CR), erhalten ein vorangestelltes
 * Apostroph (Schutz gegen Formel-Injektion, OWASP «CSV Injection»).
 */
export type CsvValue = string | number | null | undefined;

/** Byte Order Mark: Excel erkennt damit UTF-8. */
const BOM = String.fromCharCode(0xfeff);
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'number' ? String(value) : value;
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header: string[], rows: CsvValue[][]): string {
  return BOM + [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

/** ISO-Datum `2026-03-01` als `01.03.2026`. */
export const csvDate = (iso: string | null) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

/** Zeitpunkt in Schweizer Ortszeit, z. B. `01.03.2026 14:05`. */
export const csvDateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('de-CH', {
        timeZone: 'Europe/Zurich',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(new Date(iso))
        .replace(',', '')
    : '';

export function sendCsv(res: Response, filename: string, csv: string): string {
  if (!/^[a-z0-9_.-]+\.csv$/.test(filename)) throw new Error('Ungültiger Dateiname');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  return csv;
}

/** Obergrenze je Export; darüber muss gefiltert werden. */
export const CSV_MAX_ROWS = 10_000;
