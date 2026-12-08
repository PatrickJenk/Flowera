import { Inject, Injectable } from '@nestjs/common';
import {
  ASSET_TYPE_LABELS,
  SEARCH_LIMIT,
  type SearchGroup,
  type SearchResult,
  type SearchType,
  formatMaintenanceNumber,
} from '@flowera/contracts';
import type { FloweraRequestContext } from '../common/request-context.js';
import { containsText } from '../common/search.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import { sequenceFromSearch } from '../maintenance/maintenance.service.js';
import { tenantCan, tenantOf } from '../tenant/tenant.service.js';

const text = containsText;

/**
 * Globale Suche (ADR 0017): durchsucht nur Module mit Leserecht und aktivem Modul, mit denselben
 * Feldern wie die Listen. RLS begrenzt jede Abfrage auf den Mandanten. Gesucht wird nicht
 * protokolliert (keine Suchbegriffe im Audit).
 */
@Injectable()
export class SearchService {
  constructor(@Inject(TenantDb) private readonly db: TenantDb) {}

  async search(ctx: FloweraRequestContext, q: string): Promise<SearchResult> {
    const t = tenantOf(ctx);
    const searches: Array<[SearchType, string, (tx: Tx) => Promise<Omit<SearchGroup, 'type'>>]> = [
      ['contact', 'contacts.read', (tx) => contacts(tx, q)],
      ['project', 'projects.read', (tx) => projects(tx, q)],
      ['task', 'tasks.read', (tx) => tasks(tx, q)],
      ['asset', 'assets.read', (tx) => assets(tx, q)],
      ['maintenance', 'maintenance.read', (tx) => orders(tx, q)],
    ];
    return this.db.run(t.id, async (tx) => {
      const groups: SearchGroup[] = [];
      for (const [type, permission, run] of searches) {
        if (tenantCan(t, permission)) groups.push({ type, ...(await run(tx)) });
      }
      return { q, groups };
    });
  }
}

async function contacts(tx: Tx, q: string) {
  const where = { OR: [{ name: text(q) }, { email: text(q) }, { city: text(q) }] };
  const [total, rows] = await Promise.all([
    tx.contact.count({ where }),
    tx.contact.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: SEARCH_LIMIT }),
  ]);
  return {
    total,
    items: rows.map((c) => ({
      id: c.id,
      number: null,
      title: c.name,
      detail: [c.type === 'company' ? 'Unternehmen' : 'Person', c.city].filter(Boolean).join(' · '),
    })),
  };
}

async function projects(tx: Tx, q: string) {
  const where = { OR: [{ number: text(q) }, { name: text(q) }, { customer: { name: text(q) } }] };
  const [total, rows] = await Promise.all([
    tx.project.count({ where }),
    tx.project.findMany({ where, include: { customer: { select: { name: true } } }, orderBy: [{ number: 'asc' }], take: SEARCH_LIMIT }),
  ]);
  return { total, items: rows.map((p) => ({ id: p.id, number: p.number, title: p.name, detail: p.customer?.name ?? null })) };
}

async function tasks(tx: Tx, q: string) {
  const where = { OR: [{ title: text(q) }, { description: text(q) }] };
  const [total, rows] = await Promise.all([
    tx.task.count({ where }),
    tx.task.findMany({
      where,
      include: { project: { select: { number: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: SEARCH_LIMIT,
    }),
  ]);
  return {
    total,
    items: rows.map((r) => ({
      id: r.id,
      number: null,
      title: r.title,
      detail: [r.status === 'done' ? 'Erledigt' : 'Offen', r.project?.number].filter(Boolean).join(' · '),
    })),
  };
}

async function assets(tx: Tx, q: string) {
  const where = { OR: [{ number: text(q) }, { name: text(q) }, { city: text(q) }, { serialNumber: text(q) }] };
  const [total, rows] = await Promise.all([
    tx.asset.count({ where }),
    tx.asset.findMany({ where, orderBy: [{ number: 'asc' }], take: SEARCH_LIMIT }),
  ]);
  return {
    total,
    items: rows.map((a) => ({
      id: a.id,
      number: a.number,
      title: a.name,
      detail: [ASSET_TYPE_LABELS[a.type], a.city].filter(Boolean).join(' · '),
    })),
  };
}

async function orders(tx: Tx, q: string) {
  const sequence = sequenceFromSearch(q);
  const where = {
    OR: [{ title: text(q) }, { asset: { number: text(q) } }, { asset: { name: text(q) } }, ...(sequence !== null ? [{ sequence }] : [])],
  };
  const [total, rows] = await Promise.all([
    tx.maintenanceOrder.count({ where }),
    tx.maintenanceOrder.findMany({
      where,
      include: { asset: { select: { number: true, name: true } } },
      orderBy: [{ sequence: 'desc' }],
      take: SEARCH_LIMIT,
    }),
  ]);
  return {
    total,
    items: rows.map((o) => ({
      id: o.id,
      number: formatMaintenanceNumber(o.sequence),
      title: o.title,
      detail: `${o.asset.number} · ${o.asset.name}`,
    })),
  };
}
