import { Inject, Injectable } from '@nestjs/common';
import type {
  AddMemberInput,
  AuditEvent,
  Member,
  Role,
  TenantModuleState,
  TenantSummary,
  UpdateTenantInput,
  createTenantSchema,
} from '@flowera/contracts';
import { registry } from '@flowera/module-registry';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { PlatformDb, type Tx } from '../db/db.service.js';
import { snapshotTenantConfig } from '../tenancy/config-versions.js';
import { addMember, provisionTenant } from '../tenancy/provision.js';

type CreateTenant = z.output<typeof createTenantSchema>;

export const ACTIVATION_MESSAGES = {
  unknown: 'Unbekanntes Modul',
  planned: 'Dieses Modul ist geplant und noch nicht verfügbar',
  core: 'Kernmodule sind immer aktiv',
  'missing-dependencies': 'Zuerst benötigte Module aktivieren',
  'has-dependents': 'Zuerst abhängige Module deaktivieren',
} as const;

@Injectable()
export class StudioService {
  constructor(
    @Inject(PlatformDb) private readonly db: PlatformDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async listTenants(): Promise<TenantSummary[]> {
    const tenants = await this.db.client.tenant.findMany({
      orderBy: { name: 'asc' },
      include: {
        modules: { where: { enabled: true } },
        _count: { select: { memberships: { where: { status: 'active' } } } },
      },
    });
    return tenants.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      templateKey: t.templateKey,
      status: t.status,
      brandColor: t.brandColor,
      memberCount: t._count.memberships,
      enabledModules: t.modules.map((m) => m.moduleKey),
      createdAt: t.createdAt.toISOString(),
    }));
  }

  async createTenant(ctx: FloweraRequestContext, input: CreateTenant) {
    if (await this.db.client.tenant.findUnique({ where: { slug: input.slug } })) {
      throw conflict('SLUG_TAKEN', 'Dieser Kurzname ist bereits vergeben');
    }
    return this.db.client.$transaction(async (tx) => {
      const result = await provisionTenant(tx, { ...input, actorId: ctx.user?.id ?? null });
      await this.audit.platformEvent(
        ctx,
        {
          action: 'tenant.create',
          objectType: 'tenant',
          objectId: result.tenant.id,
          tenantId: result.tenant.id,
          metadata: {
            templateKey: input.templateKey,
            enabledModules: result.enabledModules,
            plannedModules: result.plannedModules,
          },
        },
        tx,
      );
      return {
        id: result.tenant.id,
        slug: result.tenant.slug,
        enabledModules: result.enabledModules,
        plannedModules: result.plannedModules,
      };
    });
  }

  async tenantDetail(id: string) {
    const tenant = await this.db.client.tenant.findUnique({
      where: { id },
      include: {
        modules: true,
        roles: { orderBy: { name: 'asc' }, include: { _count: { select: { memberships: true } } } },
        memberships: { include: { user: true, role: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!tenant) throw notFound('Mandant nicht gefunden');
    const enabled = tenant.modules.filter((m) => m.enabled).map((m) => m.moduleKey);
    const active = registry.effectiveModules(enabled);
    const modules: TenantModuleState[] = registry.modules.map((m) => ({
      key: m.key,
      name: m.name,
      description: m.description,
      category: m.category,
      version: m.version,
      status: m.status,
      dependencies: m.dependencies,
      enabled: active.has(m.key),
    }));
    const roles: Role[] = tenant.roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      permissions: r.permissions,
      isSystem: r.isSystem,
      memberCount: r._count.memberships,
    }));
    const members: Member[] = tenant.memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.user.email,
      displayName: m.user.displayName,
      roleId: m.roleId,
      roleName: m.role.name,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    }));
    // RLS: Die Plattformrolle sieht nur Ereignisse mit scope = platform.
    const events = await this.db.client.auditEvent.findMany({
      where: { tenantId: id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const actors = await this.actorNames(events.map((a) => a.actorUserId));
    const audit: AuditEvent[] = events.map((a) => ({
      id: a.id,
      action: a.action,
      objectType: a.objectType,
      objectId: a.objectId,
      result: a.result,
      actor: a.actorUserId ? (actors.get(a.actorUserId) ?? null) : null,
      createdAt: a.createdAt.toISOString(),
    }));
    return {
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        templateKey: tenant.templateKey,
        status: tenant.status,
        brandColor: tenant.brandColor,
        isDemo: tenant.isDemo,
        createdAt: tenant.createdAt.toISOString(),
      },
      modules,
      roles,
      members,
      audit,
    };
  }

  async updateTenant(ctx: FloweraRequestContext, id: string, input: UpdateTenantInput) {
    const before = await this.db.client.tenant.findUnique({ where: { id } });
    if (!before) throw notFound('Mandant nicht gefunden');
    await this.db.client.$transaction(async (tx) => {
      await this.lockTenant(tx, id);
      await tx.tenant.update({ where: { id }, data: input });
      // Name und Markenfarbe sind Teil der versionierten Konfiguration, der Status nicht.
      const configChanged =
        (input.name !== undefined && input.name !== before.name) ||
        (input.brandColor !== undefined && input.brandColor.toUpperCase() !== before.brandColor);
      if (configChanged) await snapshotTenantConfig(tx, id, 'tenant', { actorId: ctx.user?.id ?? null });
      await this.audit.platformEvent(
        ctx,
        { action: 'tenant.update', objectType: 'tenant', objectId: id, tenantId: id, metadata: { fields: Object.keys(input) } },
        tx,
      );
    });
  }

  async setModule(ctx: FloweraRequestContext, tenantId: string, moduleKey: string, enabled: boolean) {
    await this.db.client.$transaction(async (tx) => {
      await this.lockTenant(tx, tenantId);
      const current = (await tx.tenantModule.findMany({ where: { tenantId, enabled: true } })).map((m) => m.moduleKey);
      const check = enabled ? registry.canEnable(moduleKey, current) : registry.canDisable(moduleKey, current);
      if (!check.ok) {
        throw conflict(
          `MODULE_${check.reason.toUpperCase().replaceAll('-', '_')}`,
          `${ACTIVATION_MESSAGES[check.reason]}: ${check.modules.join(', ')}`,
        );
      }
      const manifest = registry.get(moduleKey)!;
      // Deaktivieren setzt nur den Status; Fachdaten bleiben unverändert erhalten.
      await tx.tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey } },
        create: { tenantId, moduleKey, version: manifest.version, enabled },
        update: { enabled, version: manifest.version },
      });
      await snapshotTenantConfig(tx, tenantId, 'module', {
        actorId: ctx.user?.id ?? null,
        note: `${manifest.name} ${enabled ? 'aktiviert' : 'deaktiviert'}`,
      });
      await this.audit.platformEvent(
        ctx,
        { action: enabled ? 'module.enable' : 'module.disable', objectType: 'module', objectId: moduleKey, tenantId },
        tx,
      );
    });
  }

  async addMember(ctx: FloweraRequestContext, tenantId: string, input: AddMemberInput) {
    return this.db.client.$transaction(async (tx) => {
      await this.lockTenant(tx, tenantId);
      const role = await tx.role.findFirst({ where: { id: input.roleId, tenantId } });
      if (!role) throw unprocessable('Rolle gehört nicht zu diesem Mandanten', { roleId: 'Ungültige Rolle' });
      const existing = await tx.membership.findFirst({ where: { tenantId, user: { email: input.email } } });
      if (existing) throw conflict('ALREADY_MEMBER', 'Diese Person ist bereits Mitglied');
      const membership = await addMember(tx, tenantId, input, role.id);
      await this.audit.platformEvent(
        ctx,
        { action: 'member.add', objectType: 'membership', objectId: membership.id, tenantId, metadata: { roleId: role.id } },
        tx,
      );
      return { id: membership.id };
    });
  }

  async setMemberStatus(ctx: FloweraRequestContext, tenantId: string, membershipId: string, status: 'active' | 'disabled') {
    const membership = await this.db.client.membership.findFirst({ where: { id: membershipId, tenantId } });
    if (!membership) throw notFound('Mitgliedschaft nicht gefunden');
    await this.db.client.$transaction(async (tx) => {
      await tx.membership.update({ where: { id: membershipId }, data: { status } });
      await this.audit.platformEvent(
        ctx,
        { action: 'member.update', objectType: 'membership', objectId: membershipId, tenantId, metadata: { status } },
        tx,
      );
    });
  }

  moduleCatalog() {
    return { modules: registry.modules, templates: registry.templates };
  }

  private async lockTenant(tx: Tx, tenantId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`;
    if (rows.length === 0) throw notFound('Mandant nicht gefunden');
  }

  private async actorNames(ids: Array<string | null>) {
    const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    const users = await this.db.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, displayName: true },
    });
    return new Map(users.map((u) => [u.id, u.displayName]));
  }
}
