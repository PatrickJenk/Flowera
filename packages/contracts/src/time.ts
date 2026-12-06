import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';
import { isoDateSchema } from './projects.js';

export const timeEntryStatusSchema = z.enum(['draft', 'submitted', 'approved', 'rejected']);
export type TimeEntryStatus = z.infer<typeof timeEntryStatusSchema>;

export const TIME_ENTRY_STATUS_LABELS: Record<TimeEntryStatus, string> = {
  draft: 'Entwurf',
  submitted: 'Eingereicht',
  approved: 'Freigegeben',
  rejected: 'Zurückgewiesen',
};

/** Nur Entwürfe und zurückgewiesene Einträge dürfen bearbeitet werden. */
export const EDITABLE_TIME_ENTRY_STATUS: readonly TimeEntryStatus[] = ['draft', 'rejected'];

export const MINUTES_PER_DAY = 24 * 60;

export const minutesSchema = z
  .number({ message: 'Dauer ist erforderlich' })
  .int('Ganze Minuten')
  .min(1, 'Mindestens 1 Minute')
  .max(MINUTES_PER_DAY, 'Höchstens 24 Stunden');

/** Akzeptiert «1:30», «1.5», «1,5» oder «90m»; liefert Minuten oder null. */
export function parseDuration(input: string): number | null {
  const value = input.trim().toLowerCase();
  let match = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = /^(\d{1,4})\s*m(in)?$/.exec(value);
  if (match) return Number(match[1]);
  match = /^(\d{1,2})(?:[.,](\d{1,2}))?\s*h?$/.exec(value);
  if (match) return Math.round((Number(match[1]) + Number(`0.${match[2] ?? '0'}`)) * 60);
  return null;
}

/** Formatiert Minuten als «h:mm». */
export function formatMinutes(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.abs(minutes);
  return `${sign}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
}

const description = z.string().trim().min(1, 'Beschreibung ist erforderlich').max(1000, 'Höchstens 1000 Zeichen');

export const createTimeEntrySchema = z.object({
  projectId: uuidSchema,
  date: isoDateSchema,
  minutes: minutesSchema,
  description,
});
export type CreateTimeEntryInput = z.input<typeof createTimeEntrySchema>;

export const updateTimeEntrySchema = createTimeEntrySchema.partial();
export type UpdateTimeEntryInput = z.input<typeof updateTimeEntrySchema>;

export const rejectTimeEntrySchema = z.object({
  reason: z.string().trim().min(3, 'Bitte einen Grund angeben').max(500),
});
export type RejectTimeEntryInput = z.input<typeof rejectTimeEntrySchema>;

export const timeEntryQuerySchema = paginationQuerySchema
  .extend({
    /** `mine`: eigene Einträge; `all`: alle Mitglieder (Recht `time.entries.read`). */
    scope: z.enum(['mine', 'all']).default('mine'),
    status: timeEntryStatusSchema.optional(),
    projectId: uuidSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
  })
  .refine((value) => !value.from || !value.to || value.to >= value.from, { message: 'Ende liegt vor dem Start', path: ['to'] });
export type TimeEntryQuery = z.infer<typeof timeEntryQuerySchema>;

export interface TimeEntry {
  id: string;
  date: string;
  minutes: number;
  description: string;
  status: TimeEntryStatus;
  project: { id: string; number: string; name: string };
  person: { userId: string; displayName: string };
  reviewedBy: { userId: string; displayName: string } | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimeEntryList {
  items: TimeEntry[];
  total: number;
  page: number;
  pageSize: number;
  /** Summe aller Einträge, die dem Filter entsprechen (nicht nur der Seite). */
  totalMinutes: number;
}

/** CSV-Export: Zeitraum Pflicht, höchstens 366 Tage. */
export const timeExportQuerySchema = z
  .object({
    scope: z.enum(['mine', 'all']).default('mine'),
    status: timeEntryStatusSchema.optional(),
    projectId: uuidSchema.optional(),
    from: isoDateSchema,
    to: isoDateSchema,
  })
  .refine((value) => value.to >= value.from, { message: 'Ende liegt vor dem Start', path: ['to'] })
  .refine((value) => (Date.parse(value.to) - Date.parse(value.from)) / 86_400_000 <= 366, {
    message: 'Höchstens 366 Tage exportieren',
    path: ['to'],
  });
export type TimeExportQuery = z.infer<typeof timeExportQuerySchema>;
