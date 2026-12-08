import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';
import { isoDateSchema } from './projects.js';

export const taskStatusSchema = z.enum(['open', 'in_progress', 'done']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  open: 'Offen',
  in_progress: 'In Arbeit',
  done: 'Erledigt',
};

/** Status, die als nicht erledigt gelten. */
export const ACTIVE_TASK_STATUS: readonly TaskStatus[] = ['open', 'in_progress'];

export const taskPrioritySchema = z.enum(['low', 'normal', 'high']);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Tief',
  normal: 'Normal',
  high: 'Hoch',
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const optionalId = z
  .union([uuidSchema, z.literal('')])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const taskFields = {
  title: z.string().trim().min(1, 'Titel ist erforderlich').max(200, 'Höchstens 200 Zeichen'),
  description: optionalText(4000),
  priority: taskPrioritySchema.default('normal'),
  dueDate: isoDateSchema
    .or(z.literal(''))
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  assigneeId: optionalId,
  projectId: optionalId,
};

export const createTaskSchema = z.object(taskFields);
export type CreateTaskInput = z.input<typeof createTaskSchema>;

/** Angaben und Status ändern; erledigte Aufgaben können wieder geöffnet werden. */
export const updateTaskSchema = z
  .object({ ...taskFields, priority: taskPrioritySchema, status: taskStatusSchema })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Keine Änderungen angegeben' });
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;

export const taskQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  /** `active`: offen oder in Arbeit. */
  status: z.union([taskStatusSchema, z.literal('active')]).optional(),
  assignee: z.literal('me').optional(),
  projectId: uuidSchema.optional(),
  overdue: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  sort: z.enum(['dueDate', 'priority', '-createdAt', '-completedAt']).default('dueDate'),
});
export type TaskQuery = z.infer<typeof taskQuerySchema>;

type PersonRef = { userId: string; displayName: string };

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  overdue: boolean;
  assignee: PersonRef | null;
  project: { id: string; number: string; name: string } | null;
  createdBy: PersonRef | null;
  completedAt: string | null;
  completedBy: PersonRef | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
