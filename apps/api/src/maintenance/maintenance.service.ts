import { Inject, Injectable } from '@nestjs/common';
import {
  MAINTENANCE_FINAL_STATUS,
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TRANSITIONS,
  type MaintenanceExportQuery,
  type MaintenanceOrder,
  type MaintenanceQuery,
  type MaintenanceStatus,
  type Paginated,
  type createMaintenanceOrderSchema,
  formatMaintenanceNumber,
  type maintenanceStatusChangeSchema,
  type updateMaintenanceOrderSchema,
} from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { CSV_MAX_ROWS, csvDate, csvDateTime, toCsv } from '../common/csv.js';
import { fromDbDate, toDbDate, todayInZurich } from '../common/dates.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantOf } from '../tenant/tenant.service.js';

type CreateOrder = z.output<typeof createMaintenanceOrderSchema>;
type UpdateOrder = z.output<typeof updateMaintenanceOrderSchema>;
type StatusChange = z.output<typeof maintenanceStatusChangeSchema>;

const person = { select: { user: { select: { id: true, displayName: true } } } } as const;
const include = {
  asset: { select: { id: true, number: true, name: true, type: true } },
  assignee: person,
  completedBy: person,
  plan: { select: { id: true, title: true } },
} as const;
type OrderRow = Prisma.MaintenanceOrderGetPayload<{ include: typeof include }>;

export const ACTIVE_MAINTENANCE_STATUS: MaintenanceStatus[] = ['open', 'planned', 'in_progress'];

const personDto = (p: { user: { id: string; displayName: string } } | null) =>
  p ? { userId: p.user.id, displayName: p.user.displayName } : null;

function toDto(row: OrderRow, today: string): MaintenanceOrder {
  const dueDate = fromDbDate(row.dueDate);
  return {
    id: row.id,
    number: formatMaintenanceNumber(row.sequence),
    title: row.title,
    description: row.description,
    type: row.type,
    priority: row.priority,
    status: row.status,
    asset: row.asset,
    assignee: personDto(row.assignee),
    dueDate,
    overdue: ACTIVE_MAINTENANCE_STATUS.includes(row.status) && dueDate < today,
    completedAt: row.completedAt?.toISOString() ?? null,
    completedBy: personDto(row.completedBy),
    resultNote: row.resultNote,
    plan: row.plan,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** `IH-000012` oder `12` → 12; sonst null. */
function sequenceFromSearch(q: string): number | null {
  const match = /^(?:IH-?)?0*(\d{1,9})$/i.exec(q.trim());
  return match ? Number(match[1]) : null;
}

/**
 * Instandhaltungsaufträge. RLS begrenzt auf den Mandanten; Statusablauf und Unveränderlichkeit
 * erledigter Aufträge sind zusätzlich per Datenbank-Trigger abgesichert (Migration 0006).
 */
@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: MaintenanceQuery): Promise<Paginated<MaintenanceOrder>> {
    const today = todayInZurich();
    const { where, orderBy } = buildQuery(ctx, query, today);
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.maintenanceOrder.count({ where }),
        tx.maintenanceOrder.findMany({
          where,
          include,
          orderBy: [...orderBy, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { total, page: query.page, pageSize: query.pageSize, items: rows.map((r) => toDto(r, today)) };
    });
  }

  /** CSV-Export mit den Filtern der Liste (Excel, de-CH); wird protokolliert. */
  async exportCsv(ctx: FloweraRequestContext, query: MaintenanceExportQuery): Promise<{ filename: string; csv: string }> {
    const today = todayInZurich();
    const { where, orderBy } = buildQuery(ctx, query, today);
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const count = await tx.maintenanceOrder.count({ where });
      if (count > CSV_MAX_ROWS) throw unprocessable(`Zu viele Aufträge (${count}). Bitte Filter verwenden.`);
      const rows = (await tx.maintenanceOrder.findMany({ where, include, orderBy: [...orderBy, { id: 'asc' }] })).map((r) =>
        toDto(r, today),
      );
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance.export',
        objectType: 'maintenance_order',
        metadata: { status: query.status ?? null, overdue: query.overdue ?? null, rows: rows.length },
      });
      const csv = toCsv(
        [
          'Nummer',
          'Titel',
          'Art',
          'Priorität',
          'Status',
          'Fällig am',
          'Überfällig',
          'Anlagennummer',
          'Anlage',
          'Zuständig',
          'Abgeschlossen am',
          'Abgeschlossen von',
          'Ergebnis oder Begründung',
        ],
        rows.map((o) => [
          o.number,
          o.title,
          MAINTENANCE_TYPE_LABELS[o.type],
          MAINTENANCE_PRIORITY_LABELS[o.priority],
          MAINTENANCE_STATUS_LABELS[o.status],
          csvDate(o.dueDate),
          o.overdue ? 'ja' : 'nein',
          o.asset.number,
          o.asset.name,
          o.assignee?.displayName ?? '',
          csvDateTime(o.completedAt),
          o.completedBy?.displayName ?? '',
          o.resultNote ?? '',
        ]),
      );
      return { filename: `instandhaltung_${today}.csv`, csv };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<MaintenanceOrder> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      const row = await tx.maintenanceOrder.findUnique({ where: { id }, include });
      if (!row) throw notFound('Auftrag nicht gefunden');
      // Summen ohne Personenbezug; nur bei aktivem Modul «Zeiterfassung» (ADR 0015).
      let time: MaintenanceOrder['time'] = null;
      if (t.enabledModules.includes('time')) {
        const groups = await tx.timeEntry.groupBy({
          by: ['status'],
          where: { maintenanceOrderId: id },
          _sum: { minutes: true },
          _count: true,
        });
        time = {
          totalMinutes: groups.reduce((sum, g) => sum + (g._sum.minutes ?? 0), 0),
          approvedMinutes: groups.find((g) => g.status === 'approved')?._sum.minutes ?? 0,
          entryCount: groups.reduce((sum, g) => sum + g._count, 0),
        };
      }
      return { ...toDto(row, todayInZurich()), time };
    });
  }

  async create(ctx: FloweraRequestContext, input: CreateOrder): Promise<MaintenanceOrder> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      await assertAsset(tx, input.assetId);
      if (input.assigneeId) await assertAssignee(tx, input.assigneeId);
      const created = await insertOrder(tx, t.id, {
        title: input.title,
        description: input.description ?? null,
        type: input.type,
        priority: input.priority,
        status: input.status,
        assetId: input.assetId,
        assigneeId: input.assigneeId ?? null,
        dueDate: toDbDate(input.dueDate),
      });
      const row = await tx.maintenanceOrder.findUniqueOrThrow({ where: { id: created.id }, include });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance.create',
        objectType: 'maintenance_order',
        objectId: row.id,
        metadata: { number: formatMaintenanceNumber(row.sequence), assetId: row.assetId },
      });
      return toDto(row, todayInZurich());
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateOrder): Promise<MaintenanceOrder> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await findForChange(tx, id);
      if (input.assetId && input.assetId !== existing.assetId) await assertAsset(tx, input.assetId);
      if (input.assigneeId && input.assigneeId !== existing.assigneeId) await assertAssignee(tx, input.assigneeId);
      const row = await tx.maintenanceOrder.update({
        where: { id },
        data: { ...input, dueDate: input.dueDate === undefined ? undefined : toDbDate(input.dueDate) },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance.update',
        objectType: 'maintenance_order',
        objectId: id,
        metadata: { fields: Object.keys(input) },
      });
      return toDto(row, todayInZurich());
    });
  }

  async changeStatus(ctx: FloweraRequestContext, id: string, input: StatusChange): Promise<MaintenanceOrder> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await findForChange(tx, id);
      if (existing.status === input.status) {
        throw conflict('MAINTENANCE_STATUS_UNCHANGED', `Der Auftrag ist bereits «${MAINTENANCE_STATUS_LABELS[input.status]}»`);
      }
      if (!MAINTENANCE_TRANSITIONS[existing.status].includes(input.status)) {
        throw conflict(
          'MAINTENANCE_TRANSITION_INVALID',
          `Wechsel von «${MAINTENANCE_STATUS_LABELS[existing.status]}» zu «${MAINTENANCE_STATUS_LABELS[input.status]}» ist nicht möglich`,
        );
      }
      const completed = input.status === 'completed';
      const row = await tx.maintenanceOrder.update({
        where: { id },
        data: {
          status: input.status,
          resultNote: MAINTENANCE_FINAL_STATUS.includes(input.status) ? input.note : existing.resultNote,
          completedAt: completed ? new Date() : null,
          completedById: completed ? ctx.user!.id : null,
        },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance.status',
        objectType: 'maintenance_order',
        objectId: id,
        metadata: { from: existing.status, to: input.status },
      });
      return toDto(row, todayInZurich());
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.maintenanceOrder.findUnique({ where: { id } });
      if (!existing) throw notFound('Auftrag nicht gefunden');
      if (existing.status !== 'open') {
        throw conflict('MAINTENANCE_NOT_DELETABLE', 'Nur offene Aufträge können gelöscht werden. Bitte stattdessen abbrechen.');
      }
      if ((await tx.timeEntry.count({ where: { maintenanceOrderId: id } })) > 0) {
        throw conflict('ORDER_HAS_TIME', 'Auf diesen Auftrag wurde Zeit gebucht. Bitte stattdessen abbrechen.');
      }
      await tx.maintenanceOrder.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance.delete',
        objectType: 'maintenance_order',
        objectId: id,
        metadata: { number: formatMaintenanceNumber(existing.sequence) },
      });
    });
  }
}

/**
 * Legt einen Auftrag mit der nächsten fortlaufenden Nummer des Mandanten an.
 * Die Advisory-Sperre serialisiert gleichzeitiges Erfassen (auch durch Wartungspläne).
 */
export async function insertOrder(
  tx: Tx,
  tenantId: string,
  data: Omit<Prisma.MaintenanceOrderUncheckedCreateInput, 'tenantId' | 'sequence'>,
): Promise<{ id: string; sequence: number; status: MaintenanceStatus; dueDate: Date }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'maintenance:' + tenantId}, 0))`;
  const last = await tx.maintenanceOrder.aggregate({ _max: { sequence: true } });
  return tx.maintenanceOrder.create({
    data: { ...data, tenantId, sequence: (last._max.sequence ?? 0) + 1 },
    select: { id: true, sequence: true, status: true, dueDate: true },
  });
}

/** Filter und Sortierung für Liste und Export. */
function buildQuery(
  ctx: FloweraRequestContext,
  query: MaintenanceExportQuery,
  today: string,
): { where: Prisma.MaintenanceOrderWhereInput; orderBy: Prisma.MaintenanceOrderOrderByWithRelationInput[] } {
  const status: Prisma.MaintenanceOrderWhereInput['status'] =
    query.status === 'active'
      ? { in: ACTIVE_MAINTENANCE_STATUS }
      : query.status === 'done'
        ? { in: [...MAINTENANCE_FINAL_STATUS] }
        : query.status;
  const sequence = query.q ? sequenceFromSearch(query.q) : null;
  const where: Prisma.MaintenanceOrderWhereInput = {
    AND: [
      status ? { status } : {},
      query.assetId ? { assetId: query.assetId } : {},
      query.assignee === 'me' ? { assigneeId: ctx.user!.id } : {},
      query.overdue === true ? { status: { in: ACTIVE_MAINTENANCE_STATUS }, dueDate: { lt: toDbDate(today) } } : {},
      query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { asset: { number: { contains: query.q, mode: 'insensitive' } } },
              { asset: { name: { contains: query.q, mode: 'insensitive' } } },
              ...(sequence !== null ? [{ sequence }] : []),
            ],
          }
        : {},
    ],
  };
  const orderBy: Prisma.MaintenanceOrderOrderByWithRelationInput[] =
    query.sort === 'priority'
      ? [{ priority: 'desc' }, { dueDate: 'asc' }]
      : query.sort.endsWith('number')
        ? [{ sequence: query.sort.startsWith('-') ? 'desc' : 'asc' }]
        : [{ dueDate: query.sort.startsWith('-') ? 'desc' : 'asc' }, { sequence: 'asc' }];
  return { where, orderBy };
}

async function findForChange(tx: Tx, id: string) {
  // Zeile sperren, damit parallele Statuswechsel nacheinander geprüft werden.
  const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM maintenance_orders WHERE id = ${id}::uuid FOR UPDATE`;
  if (locked.length === 0) throw notFound('Auftrag nicht gefunden');
  const existing = await tx.maintenanceOrder.findUniqueOrThrow({ where: { id } });
  if (MAINTENANCE_FINAL_STATUS.includes(existing.status)) {
    throw conflict('MAINTENANCE_FINAL', 'Abgeschlossene oder abgebrochene Aufträge können nicht mehr geändert werden');
  }
  return existing;
}

async function assertAsset(tx: Tx, assetId: string): Promise<void> {
  // RLS: Anlagen anderer Mandanten sind unsichtbar und gelten als nicht vorhanden.
  const asset = await tx.asset.findUnique({ where: { id: assetId }, select: { id: true } });
  if (!asset) throw unprocessable('Anlage nicht gefunden', { assetId: 'Anlage nicht gefunden' });
}

async function assertAssignee(tx: Tx, userId: string): Promise<void> {
  const membership = await tx.membership.findFirst({ where: { userId, status: 'active' }, select: { id: true } });
  if (!membership) throw unprocessable('Zuständige Person nicht gefunden', { assigneeId: 'Person ist kein aktives Mitglied' });
}
