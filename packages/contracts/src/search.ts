import { z } from 'zod';

/** Globale Suche über die Module, die die Person lesen darf (ADR 0017). */
export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Mindestens 2 Zeichen eingeben').max(100, 'Höchstens 100 Zeichen'),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const SEARCH_TYPES = ['contact', 'project', 'task', 'asset', 'maintenance'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const SEARCH_TYPE_LABELS: Record<SearchType, string> = {
  contact: 'Kontakte',
  project: 'Projekte',
  task: 'Aufgaben',
  asset: 'Anlagen',
  maintenance: 'Instandhaltungsaufträge',
};

/** Treffer pro Bereich in der Übersicht. */
export const SEARCH_LIMIT = 5;

export interface SearchHit {
  id: string;
  /** Nummer, falls vorhanden (Projekt, Anlage, Auftrag). */
  number: string | null;
  title: string;
  /** Zusatzangabe, z. B. Ort, Kunde oder Anlage. */
  detail: string | null;
}

export interface SearchGroup {
  type: SearchType;
  total: number;
  items: SearchHit[];
}

export interface SearchResult {
  q: string;
  /** Nur Bereiche mit Leserecht und aktivem Modul, in fester Reihenfolge; auch ohne Treffer. */
  groups: SearchGroup[];
}
