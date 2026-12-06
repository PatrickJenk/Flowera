import { Inject, Injectable } from '@nestjs/common';
import type { Contact, ContactQuery, Paginated, createContactSchema, updateContactSchema } from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { tenantOf } from '../tenant/tenant.service.js';

type CreateContact = z.output<typeof createContactSchema>;
type UpdateContact = z.output<typeof updateContactSchema>;

const include = { company: { select: { id: true, name: true } } } as const;
type ContactRow = Prisma.ContactGetPayload<{ include: typeof include }>;

function toDto(row: ContactRow): Contact {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    email: row.email,
    phone: row.phone,
    street: row.street,
    postalCode: row.postalCode,
    city: row.city,
    country: row.country,
    notes: row.notes,
    company: row.company,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Alle Zugriffe laufen über TenantDb.run: RLS begrenzt auf den Mandanten des
 * authentifizierten Mitglieds. Zusätzlich verhindert ein zusammengesetzter
 * Fremdschlüssel Firmenbezüge über Mandantengrenzen.
 */
@Injectable()
export class ContactsService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(ctx: FloweraRequestContext, query: ContactQuery): Promise<Paginated<Contact>> {
    const where: Prisma.ContactWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { city: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const direction = query.sort.startsWith('-') ? 'desc' : 'asc';
    const field = query.sort.replace('-', '') as 'name' | 'createdAt';
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.contact.count({ where }),
        tx.contact.findMany({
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

  async get(ctx: FloweraRequestContext, id: string): Promise<Contact & { persons: Array<{ id: string; name: string }> }> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const row = await tx.contact.findUnique({
        where: { id },
        include: { ...include, persons: { select: { id: true, name: true }, orderBy: { name: 'asc' } } },
      });
      if (!row) throw notFound('Kontakt nicht gefunden');
      return { ...toDto(row), persons: row.persons };
    });
  }

  async create(ctx: FloweraRequestContext, input: CreateContact): Promise<Contact> {
    const t = tenantOf(ctx);
    return this.db.run(t.id, async (tx) => {
      if (input.companyId) await this.assertCompany(tx, input.type, input.companyId);
      const { companyId, ...rest } = input;
      const row = await tx.contact.create({ data: { ...rest, tenantId: t.id, companyId: companyId ?? null }, include });
      await this.audit.tenant(tx, ctx, { action: 'contact.create', objectType: 'contact', objectId: row.id });
      return toDto(row);
    });
  }

  async update(ctx: FloweraRequestContext, id: string, input: UpdateContact): Promise<Contact> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.contact.findUnique({ where: { id } });
      if (!existing) throw notFound('Kontakt nicht gefunden');
      if (input.companyId) {
        if (input.companyId === id) throw unprocessable('Ein Kontakt kann nicht sich selbst zugeordnet werden', { companyId: 'Ungültig' });
        await this.assertCompany(tx, existing.type, input.companyId);
      }
      const row = await tx.contact.update({ where: { id }, data: input, include });
      await this.audit.tenant(tx, ctx, {
        action: 'contact.update',
        objectType: 'contact',
        objectId: id,
        metadata: { fields: Object.keys(input) },
      });
      return toDto(row);
    });
  }

  async remove(ctx: FloweraRequestContext, id: string): Promise<void> {
    await this.db.run(tenantOf(ctx).id, async (tx) => {
      const existing = await tx.contact.findUnique({ where: { id }, include: { _count: { select: { persons: true, projects: true } } } });
      if (!existing) throw notFound('Kontakt nicht gefunden');
      if (existing._count.persons > 0) {
        throw conflict('CONTACT_IN_USE', 'Dieser Firma sind noch Personen zugeordnet');
      }
      if (existing._count.projects > 0) {
        throw conflict('CONTACT_IN_USE', 'Dieser Kontakt ist Kunde in einem oder mehreren Projekten');
      }
      await tx.contact.delete({ where: { id } });
      await this.audit.tenant(tx, ctx, { action: 'contact.delete', objectType: 'contact', objectId: id });
    });
  }

  private async assertCompany(tx: Tx, type: 'person' | 'company', companyId: string): Promise<void> {
    if (type !== 'person') throw unprocessable('Nur Personen können einer Firma zugeordnet werden', { companyId: 'Nicht zulässig' });
    // RLS: Firmen anderer Mandanten sind hier unsichtbar und gelten als nicht vorhanden.
    const company = await tx.contact.findUnique({ where: { id: companyId }, select: { type: true } });
    if (!company || company.type !== 'company') {
      throw unprocessable('Firma nicht gefunden', { companyId: 'Firma nicht gefunden' });
    }
  }
}
