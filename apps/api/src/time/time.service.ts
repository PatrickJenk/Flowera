import { Inject, Injectable } from '@nestjs/common';
import {
  BOOKABLE_MAINTENANCE_STATUS,
  BOOKABLE_PROJECT_STATUS,
  EDITABLE_TIME_ENTRY_STATUS,
  MINUTES_PER_DAY,
  type TimeEntry,
  type TimeEntryList,
  TIME_ENTRY_STATUS_LABELS,
  type TimeEntryQuery,
  type TimeExportQuery,
  type createTimeEntrySchema,
  formatMaintenanceNumber,
  formatMinutes,
  type rejectTimeEntrySchema,
  type updateTimeEntrySchema,
} from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { CSV_MAX_ROWS, csvDate, csvDateTime, toCsv } from '../common/csv.js';
import { fromDbDate, toDbDate, todayInZurich } from '../common/dates.js';
import { conflict, forbidden, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext, TenantContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantCan, tenantOf } from '../tenant/tenant.service.js';

type CreateEntry = z.output<typeof createTimeEntrySchema>;
type UpdateEntry = z.output<typeof updateTimeEntrySchema>;
type RejectEntry = z.output<typeof rejectTimeEntrySchema>;

const person = { select: { user: { select: { id: true, displayName: true } } } } as const;
const include = {
  project: { select: { id: true, number: true, name: true } },
  maintenanceOrder: { select: { id: true, sequence: true, title: true } },
  person,
  reviewer: person,
} as const;
type EntryRow = Prisma.TimeEntryGetPayload<{ include: typeof include }>;

function toDto(row: EntryRow): TimeEntry {
  return {
    id: row.id,
    date: fromDbDate(row.date),
    minutes: row.minutes,
    description: row.description,
    status: row.status,
    project: row.project,
    maintenanceOrder: row.maintenanceOrder
      ? { id: row.maintenanceOrder.id, number: formatMaintenanceNumber(row.maintenanceOrder.sequence), title: row.maintenanceOrder.title }
      : null,
    person: { userId: row.person.user.id, displayName: row.person.user.displayName },
    reviewedBy: row.reviewer ? { userId: row.reviewer.user.id, displayName: row.reviewer.user.displayName } : null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    rejectReason: row.rejectReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Felder einer Prüfung zurücksetzen (bei Korrektur oder erneutem Einreichen). */
const clearReview = { reviewedById: null, reviewedAt: null, rejectReason: null } as const;

/**
 * Zeiterfassung mit Vier Augen Freigabe.
 * - Mitglieder sehen und bearbeiten nur eigene Einträge, ausser mit `time.entries.read`.
 * - Nur Entwürfe und zurückgewiesene Einträge sind änderbar; freigegebene sind
 *   zusätzlich per Datenbank-Trigger geschützt.
 * - Fremde Einträge ohne Leserecht liefern 404, um ihre Existenz nicht preiszugeben.
 */
@Injectable()
export class TimeService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** Filter mit Rechteprüfung; `scope=all` nur mit Lese- oder Freigaberecht. */
  private where(ctx: FloweraRequestContext, query: Omit<TimeEntryQuery, 'page' | 'pageSize'>): Prisma.TimeEntryWhereInput {
    const t = tenantOf(ctx);
    if (query.scope === 'all' && !tenantCan(t, 'time.entries.read') && !tenantCan(t, 'time.entries.approve')) throw forbidden();
    return {
      ...(query.scope === 'mine' ? { userId: ctx.user!.id } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.projectId ? { projectId: query.projectId } : {}),
      ...('maintenanceOrderId' in query && query.maintenanceOrderId ? { maintenanceOrderId: query.maintenanceOrderId } : {}),
      ...(query.from || query.to
        ? { date: { ...(query.from ? { gte: toDbDate(query.from) } : {}), ...(query.to ? { lte: toDbDate(query.to) } : {}) } }
        : {}),
    };
  }

  async list(ctx: FloweraRequestContext, query: TimeEntryQuery): Promise<TimeEntryList> {
    const t = tenantOf(ctx);
    const where = this.where(ctx, query);
    return this.db.run(t.id, async (tx) => {
      const [total, sum, rows] = await Promise.all([
        tx.timeEntry.count({ where }),
        tx.timeEntry.aggregate({ where, _sum: { minutes: true } }),
        tx.timeEntry.findMany({
          where,
          include,
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return { total, page: query.page, pageSize: query.pageSize, totalMinutes: sum._sum.minutes ?? 0, items: rows.map(toDto) };
    });
  }

  /** CSV-Export eines Zeitraums (Excel, de-CH); wird protokolliert. */
  async exportCsv(ctx: FloweraRequestContext, query: TimeExportQuery): Promise<{ filename: string; csv: string }> {
    const t = tenantOf(ctx);
    const where = this.where(ctx, query);
    return this.db.run(t.id, async (tx) => {
      const count = await tx.timeEntry.count({ where });
      if (count > CSV_MAX_ROWS)
        throw unprocessable(`Zu viele Einträge (${count}). Bitte Zeitraum verkleinern.`, { to: 'Zeitraum verkleinern' });
      const rows = (await tx.timeEntry.findMany({ where, include, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] })).map(
        toDto,
      );
      await this.audit.tenant(tx, ctx, {
        action: 'time.export',
        objectType: 'time_entry',
        metadata: { scope: query.scope, from: query.from, to: query.to, rows: rows.length },
      });
      const csv = toCsv(
        [
          'Datum',
          'Person',
          'Projektnummer',
          'Projekt',
          'Auftragsnummer',
          'Auftrag',
          'Tätigkeit',
          'Dauer (h:mm)',
          'Stunden',
          'Status',
          'Geprüft von',
          'Geprüft am',
        ],
        rows.map((e) => [
          csvDate(e.date),
          e.person.displayName,
          e.project?.number ?? '',
          e.project?.name ?? '',
          e.maintenanceOrder?.number ?? '',
          e.maintenanceOrder?.title ?? '',
          e.description,
          formatMinutes(e.minutes),
          (e.minutes / 60).toFixed(2),
          TIME_ENTRY_STATUS_LABELS[e.status],
          e.reviewedBy?.displayName ?? '',
          csvDateTime(e.reviewedAt),
        ]),
      );
      return { filename: `zeiterfassung_${query.from}_${query.to}.csv`, csv };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<TimeEntry> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => toDto(await this.findVisible(tx, ctx, id)));
  }

  async create(ctx: FloweraRequestContext, input: CreateEntry): Promise<TimeEntry> {
    const t = tenantOf(ctx);
    const userId = ctx.user!.id;
    return this.db.run(t.id, async (tx) => {
      await assertTarget(tx, t, input);
      assertNotFuture(input.date);
      await assertDailyLimit(tx, t.id, userId, input.date, input.minutes);
      const row = await tx.timeEntry.create({
        data: {
          tenantId: t.id,
          userId,
          projectId: input.projectId ?? null,
          maintenanceOrderId: input.maintenanceOrderId ?? null,
          date: toDbDate(input.date),
          minutes: input.minutes,
          description: input.description,
        },
        include,
      });
      await this.audit.tenant(tx, ctx, { action: 'time.create', objectType: 'time_entry', objectId: row.id });
      return toDto(row);
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateEntry): Promise<TimeEntry> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      const existing = await this.findOwnEditable(tx, ctx, id);
      const date = input.date ?? fromDbDate(existing.date);
      const minutes = input.minutes ?? existing.minutes;
      // Ein neues Ziel ersetzt das bisherige (Projekt oder Auftrag).
      const retarget =
        (input.projectId !== undefined && input.projectId !== existing.projectId) ||
        (input.maintenanceOrderId !== undefined && input.maintenanceOrderId !== existing.maintenanceOrderId);
      if (retarget) await assertTarget(tx, t, input);
      if (input.date) assertNotFuture(input.date);
      if (input.date || input.minutes) await assertDailyLimit(tx, t.id, existing.userId, date, minutes, id);
      const row = await tx.timeEntry.update({
        where: { id },
        data: {
          ...(retarget ? { projectId: input.projectId ?? null, maintenanceOrderId: input.maintenanceOrderId ?? null } : {}),
          date: input.date ? toDbDate(input.date) : undefined,
          minutes: input.minutes,
          description: input.description,
          // Eine Korrektur macht aus einem zurückgewiesenen Eintrag wieder einen Entwurf.
          ...(existing.status === 'rejected' ? { status: 'draft', ...clearReview } : {}),
        },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'time.update',
        objectType: 'time_entry',
        objectId: id,
        metadata: { fields: Object.keys(input) },
      });
      return toDto(row);
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      await this.findOwnEditable(tx, ctx, id);
      await tx.timeEntry.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'time.delete', objectType: 'time_entry', objectId: id });
    });
  }

  async submit(ctx: FloweraRequestContext, id: string): Promise<TimeEntry> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await this.findOwnEditable(tx, ctx, id);
      // Auf abgeschlossene Projekte und abgebrochene Aufträge darf nichts mehr eingereicht werden.
      await assertTarget(tx, tenantOf(ctx), existing);
      const row = await tx.timeEntry.update({ where: { id }, data: { status: 'submitted', ...clearReview }, include });
      await this.audit.tenant(tx, ctx, { action: 'time.submit', objectType: 'time_entry', objectId: id });
      return toDto(row);
    });
  }

  async approve(ctx: FloweraRequestContext, id: string): Promise<TimeEntry> {
    return this.review(ctx, id, { status: 'approved', rejectReason: null }, 'time.approve');
  }

  async reject(ctx: FloweraRequestContext, id: string, input: RejectEntry): Promise<TimeEntry> {
    return this.review(ctx, id, { status: 'rejected', rejectReason: input.reason }, 'time.reject');
  }

  private async review(
    ctx: FloweraRequestContext,
    id: string,
    decision: { status: 'approved' | 'rejected'; rejectReason: string | null },
    action: string,
  ): Promise<TimeEntry> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      // Freigabe-Recht schliesst das Lesen der einzureichenden Einträge ein.
      const existing = await tx.timeEntry.findUnique({ where: { id } });
      if (!existing) throw notFound('Zeiteintrag nicht gefunden');
      if (existing.userId === ctx.user!.id) {
        await this.audit.tenant(tx, ctx, {
          action,
          objectType: 'time_entry',
          objectId: id,
          result: 'denied',
          metadata: { reason: 'self' },
        });
        throw forbidden('SELF_REVIEW', 'Eigene Zeiteinträge können nicht selbst geprüft werden');
      }
      if (existing.status !== 'submitted')
        throw conflict('TIME_ENTRY_NOT_SUBMITTED', 'Nur eingereichte Zeiteinträge können geprüft werden');
      const row = await tx.timeEntry.update({
        where: { id },
        data: { ...decision, reviewedById: ctx.user!.id, reviewedAt: new Date() },
        include,
      });
      await this.audit.tenant(tx, ctx, { action, objectType: 'time_entry', objectId: id });
      return toDto(row);
    });
  }

  private async findVisible(tx: Tx, ctx: FloweraRequestContext, id: string): Promise<EntryRow> {
    const row = await tx.timeEntry.findUnique({ where: { id }, include });
    const t = tenantOf(ctx);
    if (!row || (row.userId !== ctx.user!.id && !tenantCan(t, 'time.entries.read') && !tenantCan(t, 'time.entries.approve'))) {
      throw notFound('Zeiteintrag nicht gefunden');
    }
    return row;
  }

  private async findOwnEditable(tx: Tx, ctx: FloweraRequestContext, id: string) {
    const existing = await tx.timeEntry.findUnique({ where: { id } });
    // Fremde Einträge werden nie über diese Endpunkte geändert, auch nicht von Administratoren.
    if (!existing || existing.userId !== ctx.user!.id) throw notFound('Zeiteintrag nicht gefunden');
    if (!EDITABLE_TIME_ENTRY_STATUS.includes(existing.status)) {
      throw conflict('TIME_ENTRY_LOCKED', 'Eingereichte oder freigegebene Zeiteinträge können nicht geändert werden');
    }
    return existing;
  }
}

/** Buchungsziel prüfen: Projekt geplant/aktiv oder Auftrag sichtbar und nicht abgebrochen. */
async function assertTarget(
  tx: Tx,
  t: TenantContext,
  target: { projectId?: string | null; maintenanceOrderId?: string | null },
): Promise<void> {
  if (target.projectId) return assertBookable(tx, target.projectId);
  if (!target.maintenanceOrderId) throw unprocessable('Projekt oder Auftrag wählen', { projectId: 'Projekt oder Auftrag wählen' });
  // Ohne Leserecht auf Aufträge (oder bei gesperrtem Modul) wie «nicht gefunden» behandeln.
  const order = tenantCan(t, 'maintenance.read')
    ? await tx.maintenanceOrder.findUnique({ where: { id: target.maintenanceOrderId }, select: { status: true } })
    : null;
  if (!order) throw unprocessable('Auftrag nicht gefunden', { maintenanceOrderId: 'Auftrag nicht gefunden' });
  if (!BOOKABLE_MAINTENANCE_STATUS.includes(order.status)) {
    throw unprocessable('Auf diesen Auftrag kann keine Zeit erfasst werden', { maintenanceOrderId: 'Auftrag ist abgebrochen' });
  }
}

async function assertBookable(tx: Tx, projectId: string): Promise<void> {
  const project = await tx.project.findUnique({ where: { id: projectId }, select: { status: true } });
  if (!project) throw unprocessable('Projekt nicht gefunden', { projectId: 'Projekt nicht gefunden' });
  if (!BOOKABLE_PROJECT_STATUS.includes(project.status)) {
    throw unprocessable('Auf dieses Projekt kann keine Zeit erfasst werden', { projectId: 'Projekt ist nicht geplant oder aktiv' });
  }
}

function assertNotFuture(date: string): void {
  if (date > todayInZurich()) throw unprocessable('Zeit kann nicht im Voraus erfasst werden', { date: 'Datum liegt in der Zukunft' });
}

/** Höchstens 24 Stunden pro Person und Tag; serialisiert parallele Buchungen derselben Person. */
async function assertDailyLimit(
  tx: Tx,
  tenantId: string,
  userId: string,
  date: string,
  minutes: number,
  excludeId?: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`time:${tenantId}:${userId}:${date}`}, 0))`;
  const booked = await tx.timeEntry.aggregate({
    where: { userId, date: toDbDate(date), ...(excludeId ? { id: { not: excludeId } } : {}) },
    _sum: { minutes: true },
  });
  const total = (booked._sum.minutes ?? 0) + minutes;
  if (total > MINUTES_PER_DAY) {
    throw unprocessable(`Am ${date} wären ${formatMinutes(total)} Stunden erfasst (höchstens 24:00)`, {
      minutes: 'Tageslimit überschritten',
    });
  }
}
