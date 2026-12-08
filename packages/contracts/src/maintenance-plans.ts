import { z } from 'zod';
import type { AssetRef } from './assets.js';
import { paginationQuerySchema, uuidSchema } from './common.js';
import {
  type MaintenancePriority,
  type MaintenanceStatus,
  type MaintenanceType,
  maintenancePrioritySchema,
  maintenanceTypeSchema,
} from './maintenance.js';
import { isoDateSchema } from './projects.js';

export const intervalUnitSchema = z.enum(['week', 'month', 'year']);
export type IntervalUnit = z.infer<typeof intervalUnitSchema>;

const UNIT_LABELS: Record<IntervalUnit, [string, string]> = {
  week: ['Woche', 'Wochen'],
  month: ['Monat', 'Monate'],
  year: ['Jahr', 'Jahre'],
};

export const INTERVAL_UNIT_LABELS: Record<IntervalUnit, string> = { week: 'Wochen', month: 'Monate', year: 'Jahre' };

/** «jede Woche», «alle 3 Monate», «jedes Jahr». */
export function formatInterval(value: number, unit: IntervalUnit): string {
  if (value === 1) return unit === 'week' ? 'jede Woche' : unit === 'month' ? 'jeden Monat' : 'jedes Jahr';
  return `alle ${value} ${UNIT_LABELS[unit][1]}`;
}

const parse = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return { y, m, d };
};
const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * n-te Fälligkeit ab dem Startdatum (n = 0 ist das Startdatum selbst). Monate und Jahre
 * werden vom Startdatum aus gerechnet, damit Monatsenden nicht verrutschen
 * (31.01. → 28.02. → 31.03.).
 */
export function occurrence(start: string, value: number, unit: IntervalUnit, n: number): string {
  const { y, m, d } = parse(start);
  if (unit === 'week') {
    const date = new Date(Date.UTC(y, m - 1, d + 7 * value * n));
    return date.toISOString().slice(0, 10);
  }
  const months = (unit === 'year' ? 12 : 1) * value * n;
  const total = y * 12 + (m - 1) + months;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(d, daysInMonth(ty, tm)))}`;
}

/** Verschiebt ein Kalenderdatum (YYYY-MM-DD) um n Tage. */
export function addDaysIso(date: string, days: number): string {
  const { y, m, d } = parse(date);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Erste Fälligkeit des Plans, die strikt nach `after` liegt. */
export function nextOccurrenceAfter(start: string, value: number, unit: IntervalUnit, after: string): string {
  if (start > after) return start;
  // Schrittweise ab dem Startdatum; die Obergrenze schützt vor Endlosschleifen.
  for (let n = 1; n < 100_000; n++) {
    const date = occurrence(start, value, unit, n);
    if (date > after) return date;
  }
  throw new Error('Keine Fälligkeit gefunden');
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const planFields = {
  title: z.string().trim().min(1, 'Titel ist erforderlich').max(160, 'Höchstens 160 Zeichen'),
  description: optionalText(4000),
  type: maintenanceTypeSchema,
  priority: maintenancePrioritySchema,
  assetId: uuidSchema,
  assigneeId: z
    .union([uuidSchema, z.literal('')])
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  intervalValue: z.coerce
    .number({ message: 'Bitte eine Zahl angeben' })
    .int('Bitte eine ganze Zahl angeben')
    .min(1, 'Mindestens 1')
    .max(120, 'Höchstens 120'),
  intervalUnit: intervalUnitSchema,
  /** Erste Fälligkeit; weitere Fälligkeiten werden davon aus berechnet. */
  startDate: isoDateSchema,
  /** Tage vor der Fälligkeit, an denen der Auftrag erzeugt wird. */
  leadDays: z.coerce
    .number({ message: 'Bitte eine Zahl angeben' })
    .int('Bitte eine ganze Zahl angeben')
    .min(0, 'Mindestens 0')
    .max(365, 'Höchstens 365'),
};

export const createMaintenancePlanSchema = z.object({
  ...planFields,
  priority: maintenancePrioritySchema.default('normal'),
  leadDays: planFields.leadDays.default(14),
});
export type CreateMaintenancePlanInput = z.input<typeof createMaintenancePlanSchema>;

export const updateMaintenancePlanSchema = z
  .object({ ...planFields, active: z.boolean() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Keine Änderungen angegeben' });
export type UpdateMaintenancePlanInput = z.input<typeof updateMaintenancePlanSchema>;

export const maintenancePlanQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  active: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  assetId: uuidSchema.optional(),
});
export type MaintenancePlanQuery = z.infer<typeof maintenancePlanQuerySchema>;

export interface MaintenancePlanOrderRef {
  id: string;
  number: string;
  status: MaintenanceStatus;
  dueDate: string;
}

export interface MaintenancePlan {
  id: string;
  title: string;
  description: string | null;
  type: MaintenanceType;
  priority: MaintenancePriority;
  asset: AssetRef;
  assignee: { userId: string; displayName: string } | null;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  startDate: string;
  leadDays: number;
  active: boolean;
  /** Nächste Fälligkeit, für die noch kein Auftrag erzeugt wurde. */
  nextDueDate: string;
  /** Ab diesem Tag wird der nächste Auftrag erzeugt (Fälligkeit minus Vorlauf). */
  nextGenerationDate: string;
  /** Nicht erledigter Auftrag dieses Plans; solange er besteht, wird kein weiterer erzeugt. */
  openOrder: MaintenancePlanOrderRef | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenancePlanDetail extends MaintenancePlan {
  /** Die letzten 20 Aufträge dieses Plans, neueste zuerst. */
  orders: MaintenancePlanOrderRef[];
}

export interface PlanGenerationResult {
  created: MaintenancePlanOrderRef[];
  /** Pläne, die fällig wären, aber noch einen offenen Auftrag haben. */
  waiting: number;
}
