import { Inject, Injectable } from '@nestjs/common';
import {
  ACTIVE_TASK_STATUS,
  type Paginated,
  TASK_STATUS_LABELS,
  type Task,
  type TaskQuery,
  type TaskStatus,
  type createTaskSchema,
  type updateTaskSchema,
} from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { fromDbDate, toDbDate, todayInZurich } from '../common/dates.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantOf } from '../tenant/tenant.service.js';

type CreateTask = z.output<typeof createTaskSchema>;
type UpdateTask = z.output<typeof updateTaskSchema>;

const person = { select: { user: { select: { id: true, displayName: true } } } } as const;
const include = {
  project: { select: { id: true, number: true, name: true } },
  assignee: person,
  createdBy: person,
  completedBy: person,
} as const;
type TaskRow = Prisma.TaskGetPayload<{ include: typeof include }>;

const ACTIVE: TaskStatus[] = [...ACTIVE_TASK_STATUS];

const personDto = (p: { user: { id: string; displayName: string } } | null) =>
  p ? { userId: p.user.id, displayName: p.user.displayName } : null;

function toDto(row: TaskRow, today: string): Task {
  const dueDate = row.dueDate ? fromDbDate(row.dueDate) : null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate,
    overdue: dueDate !== null && ACTIVE.includes(row.status) && dueDate < today,
    assignee: personDto(row.assignee),
    project: row.project,
    createdBy: personDto(row.createdBy),
    completedAt: row.completedAt?.toISOString() ?? null,
    completedBy: personDto(row.completedBy),
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Aufgaben. RLS begrenzt auf den Mandanten; Projekt und Personen werden zusätzlich
 * über zusammengesetzte Fremdschlüssel (tenant_id, id) im selben Mandanten erzwungen.
 */
@Injectable()
export class TasksService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: TaskQuery): Promise<Paginated<Task>> {
    const today = todayInZurich();
    const { where, orderBy } = buildQuery(ctx, query, today);
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.task.count({ where }),
        tx.task.findMany({
          where,
          include,
          orderBy: [...orderBy, { createdAt: 'desc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { total, page: query.page, pageSize: query.pageSize, items: rows.map((r) => toDto(r, today)) };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<Task> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const row = await tx.task.findUnique({ where: { id }, include });
      if (!row) throw notFound('Aufgabe nicht gefunden');
      return toDto(row, todayInZurich());
    });
  }

  async create(ctx: FloweraRequestContext, input: CreateTask): Promise<Task> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      if (input.assigneeId) await assertAssignee(tx, input.assigneeId);
      if (input.projectId) await assertProject(tx, input.projectId);
      const row = await tx.task.create({
        data: {
          tenantId: t.id,
          title: input.title,
          description: input.description ?? null,
          priority: input.priority,
          dueDate: input.dueDate ? toDbDate(input.dueDate) : null,
          assigneeId: input.assigneeId ?? null,
          projectId: input.projectId ?? null,
          createdById: ctx.user!.id,
        },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'task.create',
        objectType: 'task',
        objectId: row.id,
        metadata: { projectId: row.projectId, assigneeId: row.assigneeId },
      });
      return toDto(row, todayInZurich());
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateTask): Promise<Task> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      // Zeile sperren, damit gleichzeitiges Erledigen nicht doppelt protokolliert wird.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM tasks WHERE id = ${id}::uuid FOR UPDATE`;
      if (locked.length === 0) throw notFound('Aufgabe nicht gefunden');
      const existing = await tx.task.findUniqueOrThrow({ where: { id } });
      if (input.assigneeId && input.assigneeId !== existing.assigneeId) await assertAssignee(tx, input.assigneeId);
      if (input.projectId && input.projectId !== existing.projectId) await assertProject(tx, input.projectId);
      const statusChanged = input.status !== undefined && input.status !== existing.status;
      const fields = Object.keys(input).filter((key) => key !== 'status');
      if (input.status !== undefined && !statusChanged && fields.length === 0) {
        throw conflict('TASK_STATUS_UNCHANGED', `Die Aufgabe ist bereits «${TASK_STATUS_LABELS[input.status]}»`);
      }
      const data: Prisma.TaskUncheckedUpdateInput = {
        title: input.title,
        description: input.description,
        priority: input.priority,
        dueDate: input.dueDate === undefined ? undefined : input.dueDate ? toDbDate(input.dueDate) : null,
        assigneeId: input.assigneeId,
        projectId: input.projectId,
      };
      if (statusChanged) {
        const done = input.status === 'done';
        data.status = input.status;
        data.completedAt = done ? new Date() : null;
        data.completedById = done ? ctx.user!.id : null;
      }
      const row = await tx.task.update({ where: { id }, data, include });
      if (fields.length > 0) {
        await this.audit.tenant(tx, ctx, { action: 'task.update', objectType: 'task', objectId: id, metadata: { fields } });
      }
      if (statusChanged) {
        await this.audit.tenant(tx, ctx, {
          action: 'task.status',
          objectType: 'task',
          objectId: id,
          metadata: { from: existing.status, to: input.status! },
        });
      }
      return toDto(row, todayInZurich());
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.task.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw notFound('Aufgabe nicht gefunden');
      await tx.task.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'task.delete', objectType: 'task', objectId: id });
    });
  }
}

/** Filter und Sortierung der Liste. */
function buildQuery(
  ctx: FloweraRequestContext,
  query: TaskQuery,
  today: string,
): { where: Prisma.TaskWhereInput; orderBy: Prisma.TaskOrderByWithRelationInput[] } {
  const where: Prisma.TaskWhereInput = {
    AND: [
      query.status === 'active' ? { status: { in: ACTIVE } } : query.status ? { status: query.status } : {},
      query.assignee === 'me' ? { assigneeId: ctx.user!.id } : {},
      query.projectId ? { projectId: query.projectId } : {},
      query.overdue === true ? { status: { in: ACTIVE }, dueDate: { lt: toDbDate(today) } } : {},
      query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
              { project: { number: { contains: query.q, mode: 'insensitive' } } },
              { project: { name: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {},
    ],
  };
  const orderBy: Prisma.TaskOrderByWithRelationInput[] =
    query.sort === 'priority'
      ? [{ priority: 'desc' }, { dueDate: { sort: 'asc', nulls: 'last' } }]
      : query.sort === '-createdAt'
        ? [{ createdAt: 'desc' }]
        : query.sort === '-completedAt'
          ? [{ completedAt: { sort: 'desc', nulls: 'last' } }]
          : [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }];
  return { where, orderBy };
}

async function assertAssignee(tx: Tx, userId: string): Promise<void> {
  const membership = await tx.membership.findFirst({ where: { userId, status: 'active' }, select: { id: true } });
  if (!membership) throw unprocessable('Zuständige Person nicht gefunden', { assigneeId: 'Person ist kein aktives Mitglied' });
}

async function assertProject(tx: Tx, projectId: string): Promise<void> {
  // RLS: Projekte anderer Mandanten sind unsichtbar und gelten als nicht vorhanden.
  const project = await tx.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw unprocessable('Projekt nicht gefunden', { projectId: 'Projekt nicht gefunden' });
}
