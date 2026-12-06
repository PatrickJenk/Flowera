import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';

export const projectStatusSchema = z.enum(['planned', 'active', 'on_hold', 'completed', 'cancelled']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Geplant',
  active: 'Aktiv',
  on_hold: 'Pausiert',
  completed: 'Abgeschlossen',
  cancelled: 'Abgebrochen',
};

/** Zeit kann nur auf diese Projekte erfasst werden. */
export const BOOKABLE_PROJECT_STATUS: readonly ProjectStatus[] = ['planned', 'active'];

/** Kalenderdatum ohne Uhrzeit (YYYY-MM-DD). */
export const isoDateSchema = z.iso.date({ message: 'Datum im Format JJJJ-MM-TT' });

const optionalDate = isoDateSchema
  .or(z.literal(''))
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const projectFields = {
  number: z
    .string()
    .trim()
    .min(1, 'Projektnummer ist erforderlich')
    .max(30, 'Höchstens 30 Zeichen')
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Nur Buchstaben, Ziffern, Punkt, Bindestrich und Schrägstrich'),
  name: z.string().trim().min(1, 'Name ist erforderlich').max(160),
  description: z
    .string()
    .trim()
    .max(4000)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  status: projectStatusSchema.default('planned'),
  customerId: uuidSchema.nullable().optional(),
  startDate: optionalDate,
  endDate: optionalDate,
};

const endAfterStart = (value: { startDate?: string | null; endDate?: string | null }) =>
  !value.startDate || !value.endDate || value.endDate >= value.startDate;
const endAfterStartIssue = { message: 'Ende liegt vor dem Start', path: ['endDate'] };

export const createProjectSchema = z.object(projectFields).refine(endAfterStart, endAfterStartIssue);
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object(projectFields)
  .partial()
  .extend({ status: projectStatusSchema.optional() })
  .refine(endAfterStart, endAfterStartIssue);
export type UpdateProjectInput = z.input<typeof updateProjectSchema>;

export const projectQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  status: projectStatusSchema.optional(),
  customerId: uuidSchema.optional(),
  sort: z.enum(['number', '-number', 'name', '-name', 'createdAt', '-createdAt']).default('number'),
});
export type ProjectQuery = z.infer<typeof projectQuerySchema>;

export interface Project {
  id: string;
  number: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  customer: { id: string; name: string } | null;
  startDate: string | null;
  endDate: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends Project {
  /** Nur mit Berechtigung `time.entries.read` und aktivem Modul Zeiterfassung, sonst null. */
  time: { totalMinutes: number; approvedMinutes: number; entryCount: number } | null;
}
