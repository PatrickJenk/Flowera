import { Inject, Injectable } from '@nestjs/common';
import {
  ASSET_MAX_DEPTH,
  type Asset,
  type AssetDetail,
  type AssetQuery,
  type AssetRef,
  type AssetTreeNode,
  type Paginated,
  type createAssetSchema,
  type updateAssetSchema,
} from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { fromDbDateOrNull, toDbDate } from '../common/dates.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantOf } from '../tenant/tenant.service.js';

type CreateAsset = z.output<typeof createAssetSchema>;
type UpdateAsset = z.output<typeof updateAssetSchema>;

const refSelect = { id: true, number: true, name: true, type: true } as const;
const include = { parent: { select: refSelect }, _count: { select: { children: true } } } as const;
type AssetRow = Prisma.AssetGetPayload<{ include: typeof include }>;

/** Grenze für die Baumansicht; darüber Liste mit Filter verwenden. */
const TREE_LIMIT = 2000;

function toDto(row: AssetRow): Asset {
  return {
    id: row.id,
    number: row.number,
    name: row.name,
    type: row.type,
    status: row.status,
    parent: row.parent,
    street: row.street,
    postalCode: row.postalCode,
    city: row.city,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    commissionedOn: fromDbDateOrNull(row.commissionedOn),
    manufacturer: row.manufacturer,
    model: row.model,
    serialNumber: row.serialNumber,
    notes: row.notes,
    childCount: row._count.children,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const dateOrNull = (value: string | null | undefined) => (value === undefined ? undefined : value === null ? null : toDbDate(value));

/**
 * Anlagenregister. RLS begrenzt auf den Mandanten; die Hierarchie ist zusätzlich durch
 * zusammengesetzten Fremdschlüssel und Datenbank-Trigger (Zyklen, Tiefe) geschützt.
 * Die Prüfungen hier liefern verständliche Fehlermeldungen vor dem Trigger.
 */
@Injectable()
export class AssetsService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: AssetQuery): Promise<Paginated<Asset>> {
    const where: Prisma.AssetWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.parent ? { parentId: query.parent === 'root' ? null : query.parent } : {}),
      ...(query.q
        ? {
            OR: [
              { number: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
              { city: { contains: query.q, mode: 'insensitive' } },
              { serialNumber: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const direction = query.sort.startsWith('-') ? 'desc' : 'asc';
    const field = query.sort.replace('-', '') as 'number' | 'name' | 'createdAt';
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.asset.count({ where }),
        tx.asset.findMany({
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

  /** Alle Anlagen in Baumreihenfolge (Tiefensuche, je Ebene nach Nummer sortiert). */
  async tree(ctx: FloweraRequestContext): Promise<{ nodes: AssetTreeNode[]; truncated: boolean }> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const rows = await tx.asset.findMany({
        select: { ...refSelect, status: true, parentId: true },
        orderBy: [{ number: 'asc' }, { id: 'asc' }],
        take: TREE_LIMIT + 1,
      });
      const truncated = rows.length > TREE_LIMIT;
      const list = rows.slice(0, TREE_LIMIT);
      const byParent = new Map<string | null, typeof list>();
      const ids = new Set(list.map((r) => r.id));
      for (const row of list) {
        // Fehlt die übergeordnete Anlage im Ausschnitt, erscheint der Knoten auf oberster Ebene.
        const key = row.parentId && ids.has(row.parentId) ? row.parentId : null;
        byParent.set(key, [...(byParent.get(key) ?? []), row]);
      }
      const nodes: AssetTreeNode[] = [];
      const visit = (parentId: string | null, depth: number) => {
        for (const row of byParent.get(parentId) ?? []) {
          nodes.push({ ...row, depth });
          visit(row.id, depth + 1);
        }
      };
      visit(null, 0);
      return { nodes, truncated };
    });
  }

  async get(ctx: FloweraRequestContext, id: string): Promise<AssetDetail> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const row = await tx.asset.findUnique({ where: { id }, include });
      if (!row) throw notFound('Anlage nicht gefunden');
      const [ancestors, children] = await Promise.all([
        row.parentId ? ancestorsOf(tx, row.parentId) : Promise.resolve([]),
        tx.asset.findMany({ where: { parentId: id }, select: { ...refSelect, status: true }, orderBy: { number: 'asc' } }),
      ]);
      return { ...toDto(row), ancestors: ancestors.reverse(), children };
    });
  }

  async create(ctx: FloweraRequestContext, input: CreateAsset): Promise<Asset> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      await assertNumberFree(tx, input.number);
      if (input.parentId) await assertParent(tx, null, input.parentId);
      const row = await tx.asset.create({
        data: {
          tenantId: t.id,
          number: input.number,
          name: input.name,
          type: input.type,
          status: input.status,
          parentId: input.parentId ?? null,
          street: input.street ?? null,
          postalCode: input.postalCode ?? null,
          city: input.city ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          commissionedOn: dateOrNull(input.commissionedOn) ?? null,
          manufacturer: input.manufacturer ?? null,
          model: input.model ?? null,
          serialNumber: input.serialNumber ?? null,
          notes: input.notes ?? null,
        },
        include,
      });
      await this.audit.tenant(tx, ctx, { action: 'asset.create', objectType: 'asset', objectId: row.id });
      return toDto(row);
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateAsset): Promise<Asset> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.asset.findUnique({ where: { id } });
      if (!existing) throw notFound('Anlage nicht gefunden');
      if (input.number && input.number !== existing.number) await assertNumberFree(tx, input.number);
      if (input.parentId && input.parentId !== existing.parentId) await assertParent(tx, id, input.parentId);
      const row = await tx.asset.update({
        where: { id },
        data: { ...input, commissionedOn: dateOrNull(input.commissionedOn) },
        include,
      });
      await this.audit.tenant(tx, ctx, {
        action: 'asset.update',
        objectType: 'asset',
        objectId: id,
        metadata: {
          fields: Object.keys(input),
          ...(input.parentId !== undefined && input.parentId !== existing.parentId ? { parentFrom: existing.parentId, parentTo: input.parentId } : {}),
        },
      });
      return toDto(row);
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.asset.findUnique({
        where: { id },
        include: { _count: { select: { children: true, maintenanceOrders: true, maintenancePlans: true } } },
      });
      if (!existing) throw notFound('Anlage nicht gefunden');
      if (existing._count.children > 0) {
        throw conflict('ASSET_HAS_CHILDREN', 'Diese Anlage hat Unteranlagen. Bitte zuerst umhängen oder löschen.');
      }
      // Auch bei deaktiviertem Modul Instandhaltung: Aufträge bleiben als Nachweis erhalten.
      if (existing._count.maintenanceOrders > 0) {
        throw conflict('ASSET_HAS_ORDERS', 'Für diese Anlage bestehen Instandhaltungsaufträge. Sie kann nicht gelöscht werden.');
      }
      if (existing._count.maintenancePlans > 0) {
        throw conflict('ASSET_HAS_PLANS', 'Für diese Anlage bestehen Wartungspläne. Bitte zuerst die Pläne löschen.');
      }
      await tx.asset.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'asset.delete', objectType: 'asset', objectId: id });
    });
  }
}

/** Kette der übergeordneten Anlagen, beginnend bei `startId` (RLS: nur eigener Mandant). */
async function ancestorsOf(tx: Tx, startId: string): Promise<AssetRef[]> {
  return tx.$queryRaw<AssetRef[]>`
    WITH RECURSIVE up AS (
      SELECT id, parent_id, number, name, type::text AS type, 1 AS depth FROM assets WHERE id = ${startId}::uuid
      UNION ALL
      SELECT a.id, a.parent_id, a.number, a.name, a.type::text, up.depth + 1
        FROM assets a JOIN up ON a.id = up.parent_id WHERE up.depth < 64
    )
    SELECT id, number, name, type FROM up ORDER BY depth`;
}

/** Höhe des Teilbaums unterhalb einer Anlage (0 = keine Unteranlagen). */
async function subtreeHeight(tx: Tx, id: string): Promise<number> {
  const [row] = await tx.$queryRaw<Array<{ height: number }>>`
    WITH RECURSIVE down AS (
      SELECT id, 0 AS depth FROM assets WHERE id = ${id}::uuid
      UNION ALL
      SELECT a.id, down.depth + 1 FROM assets a JOIN down ON a.parent_id = down.id WHERE down.depth < 64
    )
    SELECT max(depth)::int AS height FROM down`;
  return row?.height ?? 0;
}

async function assertParent(tx: Tx, id: string | null, parentId: string): Promise<void> {
  // RLS: Anlagen anderer Mandanten sind unsichtbar und gelten als nicht vorhanden.
  const chain = await ancestorsOf(tx, parentId);
  if (chain.length === 0) throw unprocessable('Übergeordnete Anlage nicht gefunden', { parentId: 'Anlage nicht gefunden' });
  if (id && chain.some((a) => a.id === id)) {
    throw unprocessable('Eine Anlage kann nicht unter sich selbst oder eine ihrer Unteranlagen gehängt werden', {
      parentId: 'Zyklische Zuordnung',
    });
  }
  const height = id ? await subtreeHeight(tx, id) : 0;
  if (chain.length + 1 + height > ASSET_MAX_DEPTH) {
    throw unprocessable(`Die Hierarchie darf höchstens ${ASSET_MAX_DEPTH} Ebenen haben`, { parentId: 'Hierarchie zu tief' });
  }
}

async function assertNumberFree(tx: Tx, number: string): Promise<void> {
  const taken = await tx.asset.findFirst({ where: { number }, select: { id: true } });
  if (taken) throw conflict('ASSET_NUMBER_TAKEN', `Die Anlagennummer ${number} ist bereits vergeben`);
}
