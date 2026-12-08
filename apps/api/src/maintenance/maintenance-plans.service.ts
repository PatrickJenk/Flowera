import { Inject, Injectable } from '@nestjs/common';
import {
  type MaintenancePlan,
  type MaintenancePlanDetail,
  type MaintenancePlanOrderRef,
  type MaintenancePlanQuery,
  type Paginated,
  type PlanGenerationResult,
  addDaysIso,
  type createMaintenancePlanSchema,
  formatMaintenanceNumber,
  nextOccurrenceAfter,
  type updateMaintenancePlanSchema,
} from '@flowera/contracts';
import type { z } from 'zod';
import { type AuditInput, AuditService } from '../common/audit.service.js';
import { fromDbDate, toDbDate, todayInZurich } from '../common/dates.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantOf } from '../tenant/tenant.service.js';
import { ACTIVE_MAINTENANCE_STATUS, insertOrder } from './maintenance.service.js';

type CreatePlan = z.output<typeof createMaintenancePlanSchema>;
type UpdatePlan = z.output<typeof updateMaintenancePlanSchema>;

const orderRef = { select: { id: true, sequence: true, status: true, dueDate: true } } as const;
const include = {
  asset: { select: { id: true, number: true, name: true, type: true } },
  assignee: { select: { user: { select: { id: true, displayName: true } } } },
  orders: { ...orderRef, where: { status: { in: ACTIVE_MAINTENANCE_STATUS } }, take: 1 },
} as const;
type PlanRow = Prisma.MaintenancePlanGetPayload<{ include: typeof include }>;
type PlanData = Prisma.MaintenancePlanGetPayload<object>;

const toRef = (o: { id: string; sequence: number; status: MaintenancePlanOrderRef['status']; dueDate: Date }): MaintenancePlanOrderRef => ({
  id: o.id,
  number: formatMaintenanceNumber(o.sequence),
  status: o.status,
  dueDate: fromDbDate(o.dueDate),
});

function toDto(row: PlanRow): MaintenancePlan {
  const nextDueDate = fromDbDate(row.nextDueDate);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    type: row.type,
    priority: row.priority,
    asset: row.asset,
    assignee: row.assignee ? { userId: row.assignee.user.id, displayName: row.assignee.user.displayName } : null,
    intervalValue: row.intervalValue,
    intervalUnit: row.intervalUnit,
    startDate: fromDbDate(row.startDate),
    leadDays: row.leadDays,
    active: row.active,
    nextDueDate,
    nextGenerationDate: addDaysIso(nextDueDate, -row.leadDays),
    openOrder: row.orders[0] ? toRef(row.orders[0]) : null,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Erzeugung für einen Plan; Ergebnis für Rückmeldung und Zählung. */
type GenerationOutcome =
  { kind: 'created'; order: MaintenancePlanOrderRef } | { kind: 'waiting' } | { kind: 'not_due' } | { kind: 'inactive' };

/**
 * Wiederkehrende Wartungspläne (ADR 0013). Ein Plan erzeugt Aufträge ab «Fälligkeit minus Vorlauf».
 * Solange ein Auftrag des Plans nicht erledigt ist, entsteht kein weiterer (zusätzlich per
 * eindeutigem Teilindex in der Datenbank abgesichert).
 */
@Injectable()
export class MaintenancePlansService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: MaintenancePlanQuery): Promise<Paginated<MaintenancePlan>> {
    const where: Prisma.MaintenancePlanWhereInput = {
      AND: [
        query.active === undefined ? {} : { active: query.active },
        query.assetId ? { assetId: query.assetId } : {},
        query.q
          ? {
              OR: [
                { title: { contains: query.q, mode: 'insensitive' } },
                { asset: { number: { contains: query.q, mode: 'insensitive' } } },
                { asset: { name: { contains: query.q, mode: 'insensitive' } } },
              ],
            }
          : {},
      ],
    };
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.maintenancePlan.count({ where }),
        tx.maintenancePlan.findMany({
          where,
          include,
          orderBy: [{ active: 'desc' }, { nextDueDate: 'asc' }, { title: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { total, page: query.page, pageSize: query.pageSize, items: rows.map(toDto) };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<MaintenancePlanDetail> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const row = await tx.maintenancePlan.findUnique({ where: { id }, include });
      if (!row) throw notFound('Wartungsplan nicht gefunden');
      const orders = await tx.maintenanceOrder.findMany({ where: { planId: id }, ...orderRef, orderBy: { sequence: 'desc' }, take: 20 });
      return { ...toDto(row), orders: orders.map(toRef) };
    });
  }

  async create(ctx: FloweraRequestContext, input: CreatePlan): Promise<MaintenancePlan> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      await assertAsset(tx, input.assetId);
      if (input.assigneeId) await assertAssignee(tx, input.assigneeId);
      const row = await tx.maintenancePlan.create({
        data: {
          tenantId: t.id,
          title: input.title,
          description: input.description ?? null,
          type: input.type,
          priority: input.priority,
          assetId: input.assetId,
          assigneeId: input.assigneeId ?? null,
          intervalValue: input.intervalValue,
          intervalUnit: input.intervalUnit,
          startDate: toDbDate(input.startDate),
          leadDays: input.leadDays,
          nextDueDate: toDbDate(input.startDate),
        },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance_plan.create',
        objectType: 'maintenance_plan',
        objectId: row.id,
        metadata: { assetId: row.assetId },
      });
      return toDto(row);
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdatePlan): Promise<MaintenancePlan> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await lockPlan(tx, id);
      if (input.assetId && input.assetId !== existing.assetId) await assertAsset(tx, input.assetId);
      if (input.assigneeId && input.assigneeId !== existing.assigneeId) await assertAssignee(tx, input.assigneeId);
      const data: Prisma.MaintenancePlanUncheckedUpdateInput = {
        ...input,
        startDate: input.startDate === undefined ? undefined : toDbDate(input.startDate),
      };
      // Neuer Rhythmus: nächste Fälligkeit neu ab Startdatum berechnen, ohne bereits erzeugte Termine zu wiederholen.
      if (input.startDate !== undefined || input.intervalValue !== undefined || input.intervalUnit !== undefined) {
        const start = input.startDate ?? fromDbDate(existing.startDate);
        const value = input.intervalValue ?? existing.intervalValue;
        const unit = input.intervalUnit ?? existing.intervalUnit;
        const last = await tx.maintenanceOrder.findFirst({
          where: { planId: id },
          orderBy: { dueDate: 'desc' },
          select: { dueDate: true },
        });
        data.nextDueDate = toDbDate(last ? nextOccurrenceAfter(start, value, unit, fromDbDate(last.dueDate)) : start);
      }
      const row = await tx.maintenancePlan.update({ where: { id }, data, include });
      await this.audit.tenant(tx, ctx, {
        action: 'maintenance_plan.update',
        objectType: 'maintenance_plan',
        objectId: id,
        metadata: { fields: Object.keys(input) },
      });
      return toDto(row);
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.maintenancePlan.findUnique({ where: { id }, include: { _count: { select: { orders: true } } } });
      if (!existing) throw notFound('Wartungsplan nicht gefunden');
      if (existing._count.orders > 0) {
        throw conflict('PLAN_HAS_ORDERS', 'Aus diesem Plan wurden bereits Aufträge erzeugt. Bitte den Plan stattdessen pausieren.');
      }
      await tx.maintenancePlan.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'maintenance_plan.delete', objectType: 'maintenance_plan', objectId: id });
    });
  }

  /** «Auftrag jetzt erzeugen»: unabhängig vom Vorlauf, aber nie ein zweiter offener Auftrag. */
  async generateNow(ctx: FloweraRequestContext, id: string): Promise<PlanGenerationResult> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      const plan = await lockPlan(tx, id);
      if (!plan.active) throw conflict('PLAN_INACTIVE', 'Der Plan ist pausiert. Bitte zuerst aktivieren.');
      const outcome = await this.generateForPlan(tx, plan, todayInZurich(), true, {
        tenantId: t.id,
        requestId: ctx.requestId,
        userId: ctx.user?.id,
      });
      if (outcome.kind === 'waiting') {
        throw conflict('PLAN_ORDER_OPEN', 'Für diesen Plan besteht bereits ein nicht erledigter Auftrag.');
      }
      return { created: outcome.kind === 'created' ? [outcome.order] : [], waiting: 0 };
    });
  }

  /** Alle fälligen Pläne eines Mandanten (Schaltfläche und Hintergrundjob). */
  async generateDue(tenantId: string, actor: { requestId: string; userId?: string }): Promise<PlanGenerationResult> {
    const today = todayInZurich();
    return this.db.run(tenantId, async (tx) => {
      // Kandidaten grob vorfiltern (Vorlauf höchstens 365 Tage), genau prüft generateForPlan.
      const candidates = await tx.maintenancePlan.findMany({
        where: { active: true, nextDueDate: { lte: toDbDate(addDaysIso(today, 365)) } },
        select: { id: true },
        orderBy: { nextDueDate: 'asc' },
      });
      const result: PlanGenerationResult = { created: [], waiting: 0 };
      for (const { id } of candidates) {
        const plan = await lockPlan(tx, id);
        const outcome = await this.generateForPlan(tx, plan, today, false, { tenantId, ...actor });
        if (outcome.kind === 'created') result.created.push(outcome.order);
        if (outcome.kind === 'waiting') result.waiting += 1;
      }
      return result;
    });
  }

  private async generateForPlan(
    tx: Tx,
    plan: PlanData,
    today: string,
    ignoreLead: boolean,
    actor: { tenantId: string; requestId: string; userId?: string },
  ): Promise<GenerationOutcome> {
    if (!plan.active) return { kind: 'inactive' };
    const due = fromDbDate(plan.nextDueDate);
    if (!ignoreLead && addDaysIso(due, -plan.leadDays) > today) return { kind: 'not_due' };
    const open = await tx.maintenanceOrder.count({ where: { planId: plan.id, status: { in: ACTIVE_MAINTENANCE_STATUS } } });
    if (open > 0) return { kind: 'waiting' };
    // Zuständige Person nur übernehmen, wenn sie noch aktives Mitglied ist.
    const assigneeActive = plan.assigneeId
      ? (await tx.membership.count({ where: { userId: plan.assigneeId, status: 'active' } })) > 0
      : false;
    const order = await insertOrder(tx, actor.tenantId, {
      title: plan.title,
      description: plan.description,
      type: plan.type,
      priority: plan.priority,
      status: 'open',
      assetId: plan.assetId,
      assigneeId: assigneeActive ? plan.assigneeId : null,
      dueDate: plan.nextDueDate,
      planId: plan.id,
    });
    // Nächste Fälligkeit; verpasste Termine werden übersprungen (der erzeugte Auftrag deckt sie ab).
    const start = fromDbDate(plan.startDate);
    let next = nextOccurrenceAfter(start, plan.intervalValue, plan.intervalUnit, due);
    let skipped = 0;
    while (next < today) {
      next = nextOccurrenceAfter(start, plan.intervalValue, plan.intervalUnit, next);
      skipped += 1;
    }
    await tx.maintenancePlan.update({ where: { id: plan.id }, data: { nextDueDate: toDbDate(next) } });
    const audit: AuditInput = {
      action: 'maintenance.create',
      objectType: 'maintenance_order',
      objectId: order.id,
      metadata: { number: formatMaintenanceNumber(order.sequence), assetId: plan.assetId, planId: plan.id, skippedDates: skipped },
    };
    await this.audit.tenantSystem(tx, actor, audit);
    return { kind: 'created', order: toRef(order) };
  }
}

async function lockPlan(tx: Tx, id: string): Promise<PlanData> {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM maintenance_plans WHERE id = ${id}::uuid FOR UPDATE`;
  if (locked.length === 0) throw notFound('Wartungsplan nicht gefunden');
  return tx.maintenancePlan.findUniqueOrThrow({ where: { id } });
}

async function assertAsset(tx: Tx, assetId: string): Promise<void> {
  const asset = await tx.asset.findUnique({ where: { id: assetId }, select: { id: true } });
  if (!asset) throw unprocessable('Anlage nicht gefunden', { assetId: 'Anlage nicht gefunden' });
}

async function assertAssignee(tx: Tx, userId: string): Promise<void> {
  const membership = await tx.membership.findFirst({ where: { userId, status: 'active' }, select: { id: true } });
  if (!membership) throw unprocessable('Zuständige Person nicht gefunden', { assigneeId: 'Person ist kein aktives Mitglied' });
}
