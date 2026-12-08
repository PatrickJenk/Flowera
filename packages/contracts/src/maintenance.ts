import { z } from 'zod';
import type { AssetRef } from './assets.js';
import { paginationQuerySchema, uuidSchema } from './common.js';
import { isoDateSchema } from './projects.js';

export const maintenanceTypeSchema = z.enum(['inspection', 'preventive', 'corrective', 'fault']);
export type MaintenanceType = z.infer<typeof maintenanceTypeSchema>;

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  inspection: 'Inspektion',
  preventive: 'Wartung',
  corrective: 'Instandsetzung',
  fault: 'Störung',
};

export const maintenancePrioritySchema = z.enum(['low', 'normal', 'high', 'urgent']);
export type MaintenancePriority = z.infer<typeof maintenancePrioritySchema>;

export const MAINTENANCE_PRIORITY_LABELS: Record<MaintenancePriority, string> = {
  low: 'Tief',
  normal: 'Normal',
  high: 'Hoch',
  urgent: 'Dringend',
};

export const maintenanceStatusSchema = z.enum(['open', 'planned', 'in_progress', 'completed', 'cancelled']);
export type MaintenanceStatus = z.infer<typeof maintenanceStatusSchema>;

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceStatus, string> = {
  open: 'Offen',
  planned: 'Geplant',
  in_progress: 'In Arbeit',
  completed: 'Abgeschlossen',
  cancelled: 'Abgebrochen',
};

/** Erlaubte Statuswechsel; identisch mit dem Datenbank-Trigger (Migration 0006). */
export const MAINTENANCE_TRANSITIONS: Record<MaintenanceStatus, readonly MaintenanceStatus[]> = {
  open: ['planned', 'in_progress', 'cancelled'],
  planned: ['open', 'in_progress', 'cancelled'],
  in_progress: ['planned', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** Auf diese Aufträge kann Zeit gebucht werden; abgeschlossene bleiben buchbar (Nacherfassung), abgebrochene nicht. */
export const BOOKABLE_MAINTENANCE_STATUS: readonly MaintenanceStatus[] = ['open', 'planned', 'in_progress', 'completed'];

/** Status, die als erledigt gelten (unveränderlich). */
export const MAINTENANCE_FINAL_STATUS: readonly MaintenanceStatus[] = ['completed', 'cancelled'];

export const formatMaintenanceNumber = (sequence: number) => `IH-${String(sequence).padStart(6, '0')}`;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const orderFields = {
  title: z.string().trim().min(1, 'Titel ist erforderlich').max(160, 'Höchstens 160 Zeichen'),
  description: optionalText(4000),
  type: maintenanceTypeSchema,
  priority: maintenancePrioritySchema.default('normal'),
  assetId: uuidSchema,
  assigneeId: z
    .union([uuidSchema, z.literal('')])
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  dueDate: isoDateSchema,
};

export const createMaintenanceOrderSchema = z.object({
  ...orderFields,
  status: z.enum(['open', 'planned']).default('open'),
});
export type CreateMaintenanceOrderInput = z.input<typeof createMaintenanceOrderSchema>;

/** Stammdaten ändern; der Status wird nur über den Statuswechsel geändert. */
export const updateMaintenanceOrderSchema = z.object(orderFields).partial();
export type UpdateMaintenanceOrderInput = z.input<typeof updateMaintenanceOrderSchema>;

export const maintenanceStatusChangeSchema = z
  .object({
    status: maintenanceStatusSchema,
    note: optionalText(4000),
  })
  .refine((value) => !MAINTENANCE_FINAL_STATUS.includes(value.status) || Boolean(value.note), {
    message: 'Bitte Ergebnis oder Begründung angeben',
    path: ['note'],
  });
export type MaintenanceStatusChangeInput = z.input<typeof maintenanceStatusChangeSchema>;

export const maintenanceQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  /** `active`: offen, geplant oder in Arbeit; `done`: abgeschlossen oder abgebrochen. */
  status: z.union([maintenanceStatusSchema, z.literal('active'), z.literal('done')]).optional(),
  assetId: uuidSchema.optional(),
  assignee: z.literal('me').optional(),
  overdue: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  sort: z.enum(['dueDate', '-dueDate', 'number', '-number', 'priority']).default('dueDate'),
});
export type MaintenanceQuery = z.infer<typeof maintenanceQuerySchema>;

export interface MaintenanceOrder {
  id: string;
  number: string;
  title: string;
  description: string | null;
  type: MaintenanceType;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  asset: AssetRef;
  assignee: { userId: string; displayName: string } | null;
  dueDate: string;
  overdue: boolean;
  completedAt: string | null;
  completedBy: { userId: string; displayName: string } | null;
  resultNote: string | null;
  /** Wartungsplan, aus dem der Auftrag erzeugt wurde. */
  plan: { id: string; title: string } | null;
  /** Gebuchte Arbeitszeit (nur in der Detailansicht und bei aktivem Modul «Zeiterfassung»). */
  time?: { totalMinutes: number; approvedMinutes: number; entryCount: number } | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

/** CSV-Export mit den Filtern der Liste, ohne Seiten. */
export const maintenanceExportQuerySchema = maintenanceQuerySchema.omit({ page: true, pageSize: true });
export type MaintenanceExportQuery = z.infer<typeof maintenanceExportQuerySchema>;
