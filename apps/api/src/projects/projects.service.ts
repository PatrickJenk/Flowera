import { Inject, Injectable } from '@nestjs/common';
import type { Paginated, Project, ProjectDetail, ProjectQuery, createProjectSchema, updateProjectSchema } from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { fromDbDateOrNull, toDbDate } from '../common/dates.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantCan, tenantOf } from '../tenant/tenant.service.js';

type CreateProject = z.output<typeof createProjectSchema>;
type UpdateProject = z.output<typeof updateProjectSchema>;

const include = { customer: { select: { id: true, name: true } } } as const;
type ProjectRow = Prisma.ProjectGetPayload<{ include: typeof include }>;

function toDto(row: ProjectRow): Project {
  return {
    id: row.id,
    number: row.number,
    name: row.name,
    description: row.description,
    status: row.status,
    customer: row.customer,
    startDate: fromDbDateOrNull(row.startDate),
    endDate: fromDbDateOrNull(row.endDate),
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const optionalDate = (value: string | null | undefined) => (value === undefined ? undefined : value === null ? null : toDbDate(value));

/**
 * Projekte eines Mandanten. RLS begrenzt alle Abfragen auf den Mandanten;
 * der zusammengesetzte Fremdschlüssel verhindert Kunden aus anderen Mandanten.
 */
@Injectable()
export class ProjectsService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: ProjectQuery): Promise<Paginated<Project>> {
    const where: Prisma.ProjectWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.q
        ? {
            OR: [
              { number: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
              { customer: { name: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const direction = query.sort.startsWith('-') ? 'desc' : 'asc';
    const field = query.sort.replace('-', '') as 'number' | 'name' | 'createdAt';
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.project.count({ where }),
        tx.project.findMany({
          where,
          include,
          orderBy: [{ [field]: direction }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { total, page: query.page, pageSize: query.pageSize, items: rows.map(toDto) };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<ProjectDetail> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      const row = await tx.project.findUnique({ where: { id }, include });
      if (!row) throw notFound('Projekt nicht gefunden');
      let time: ProjectDetail['time'] = null;
      if (tenantCan(t, 'time.entries.read')) {
        const groups = await tx.timeEntry.groupBy({ by: ['status'], where: { projectId: id }, _sum: { minutes: true }, _count: true });
        time = {
          totalMinutes: groups.reduce((sum, g) => sum + (g._sum.minutes ?? 0), 0),
          approvedMinutes: groups.find((g) => g.status === 'approved')?._sum.minutes ?? 0,
          entryCount: groups.reduce((sum, g) => sum + g._count, 0),
        };
      }
      return { ...toDto(row), time };
    });
  }

  async create(ctx: FloweraRequestContext, input: CreateProject): Promise<Project> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      if (input.customerId) await assertCustomer(tx, input.customerId);
      await assertNumberFree(tx, input.number);
      const row = await tx.project.create({
        data: {
          tenantId: t.id,
          number: input.number,
          name: input.name,
          description: input.description ?? null,
          status: input.status,
          customerId: input.customerId ?? null,
          startDate: optionalDate(input.startDate) ?? null,
          endDate: optionalDate(input.endDate) ?? null,
        },
        include,
      });
      await this.audit.tenant(tx, ctx, { action: 'project.create', objectType: 'project', objectId: row.id });
      return toDto(row);
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateProject): Promise<Project> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.project.findUnique({ where: { id } });
      if (!existing) throw notFound('Projekt nicht gefunden');
      if (input.customerId) await assertCustomer(tx, input.customerId);
      if (input.number && input.number !== existing.number) await assertNumberFree(tx, input.number);
      // Laufzeit gegen bestehende Werte prüfen, wenn nur ein Datum geändert wird.
      const start = input.startDate !== undefined ? input.startDate : fromDbDateOrNull(existing.startDate);
      const end = input.endDate !== undefined ? input.endDate : fromDbDateOrNull(existing.endDate);
      if (start && end && end < start) throw unprocessable('Ende liegt vor dem Start', { endDate: 'Ende liegt vor dem Start' });
      if (input.status && input.status !== existing.status && (input.status === 'completed' || input.status === 'cancelled')) {
        const open = await tx.timeEntry.count({ where: { projectId: id, status: 'submitted' } });
        if (open > 0) throw conflict('PROJECT_OPEN_TIME', `Es sind noch ${open} eingereichte Zeiteinträge offen`);
      }
      const row = await tx.project.update({
        where: { id },
        data: {
          number: input.number,
          name: input.name,
          description: input.description,
          status: input.status,
          customerId: input.customerId,
          startDate: optionalDate(input.startDate),
          endDate: optionalDate(input.endDate),
        },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'project.update',
        objectType: 'project',
        objectId: id,
        metadata: {
          fields: Object.keys(input),
          ...(input.status && input.status !== existing.status ? { statusFrom: existing.status, statusTo: input.status } : {}),
        },
      });
      return toDto(row);
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.project.findUnique({ where: { id }, include: { _count: { select: { timeEntries: true, tasks: true } } } });
      if (!existing) throw notFound('Projekt nicht gefunden');
      if (existing._count.timeEntries > 0) {
        throw conflict(
          'PROJECT_IN_USE',
          'Auf diesem Projekt ist Zeit erfasst. Setzen Sie es stattdessen auf «Abgeschlossen» oder «Abgebrochen».',
        );
      }
      if (existing._count.tasks > 0) {
        throw conflict(
          'PROJECT_IN_USE',
          'Diesem Projekt sind Aufgaben zugeordnet. Bitte zuerst die Aufgaben löschen oder einem anderen Projekt zuordnen.',
        );
      }
      await tx.project.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'project.delete', objectType: 'project', objectId: id });
    });
  }
}

async function assertCustomer(tx: Tx, customerId: string): Promise<void> {
  // RLS: Kontakte anderer Mandanten sind unsichtbar und gelten als nicht vorhanden.
  const customer = await tx.contact.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!customer) throw unprocessable('Kunde nicht gefunden', { customerId: 'Kunde nicht gefunden' });
}

async function assertNumberFree(tx: Tx, number: string): Promise<void> {
  const taken = await tx.project.findFirst({ where: { number }, select: { id: true } });
  if (taken) throw conflict('PROJECT_NUMBER_TAKEN', `Die Projektnummer ${number} ist bereits vergeben`);
}
