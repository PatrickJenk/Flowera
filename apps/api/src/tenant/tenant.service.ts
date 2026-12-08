import { Inject, Injectable } from '@nestjs/common';
import type {
  AuditEvent,
  DashboardData,
  Member,
  Paginated,
  Role,
  TenantContextInfo,
  UpdateMemberInput,
  roleInputSchema,
} from '@flowera/contracts';
import { ALL_PERMISSIONS, expandPermissions, hasPermission, registry } from '@flowera/module-registry';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { addDays, toDbDate, todayInZurich } from '../common/dates.js';
import { conflict, forbidden, notFound, unprocessable } from '../common/errors.js';
import type { FloweraRequestContext, TenantContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';

type RoleInput = z.output<typeof roleInputSchema>;

/** Die Laufzeitrolle darf nur diese Benutzerspalten lesen (Spalten-Grant). */
const USER_COLUMNS = { id: true, email: true, displayName: true } as const;

@Injectable()
export class TenantService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  context(ctx: FloweraRequestContext): TenantContextInfo {
    const t = tenantOf(ctx);
    return {
      tenant: {
        id: t.id,
        slug: t.slug,
        name: t.name,
        brandColor: t.brandColor,
        // Version im Pfad: neues Logo umgeht den Browser-Cache.
        logoUrl: t.logoAssetId ? `/api/v1/t/${t.slug}/logo?v=${t.logoAssetId}` : null,
      },
      user: { id: ctx.user!.id, displayName: ctx.user!.displayName, email: ctx.user!.email },
      role: { id: t.roleId, name: t.roleName },
      // Nur wirksame Berechtigungen: Rechte deaktivierter Module blendet das Kundenportal aus.
      permissions: t.permissions.filter((p) => tenantCan(t, p)),
      enabledModules: [...t.enabledModules],
      navigation: registry.navigation(t.enabledModules, t.permissions),
    };
  }

  /** Aktuelles Logo des eigenen Mandanten (RLS: nur Dateien dieses Mandanten sichtbar). */
  async logo(ctx: FloweraRequestContext): Promise<{ contentType: string; data: Uint8Array }> {
    const t = tenantOf(ctx);
    if (!t.logoAssetId) throw notFound('Kein Logo hinterlegt');
    return this.db.run(t.id, async (tx) => {
      const asset = await tx.tenantAsset.findUnique({ where: { id: t.logoAssetId! }, select: { contentType: true, data: true } });
      if (!asset) throw notFound('Kein Logo hinterlegt');
      return asset;
    });
  }

  async dashboard(ctx: FloweraRequestContext): Promise<DashboardData> {
    const t = tenantOf(ctx);
    const can = (permission: string) => tenantCan(t, permission);
    return this.db.run(t.id, async (tx) => ({
      tenantName: t.name,
      memberCount: can('core.members.read') ? await tx.membership.count({ where: { status: 'active' } }) : null,
      contactCount: can('contacts.read') ? await tx.contact.count() : null,
      openProjectCount: can('projects.read') ? await tx.project.count({ where: { status: { in: ['planned', 'active'] } } }) : null,
      myRecentMinutes: can('time.entries.own')
        ? ((
            await tx.timeEntry.aggregate({
              where: { userId: ctx.user!.id, date: { gte: toDbDate(addDays(todayInZurich(), -6)) } },
              _sum: { minutes: true },
            })
          )._sum.minutes ?? 0)
        : null,
      pendingApprovalCount: can('time.entries.approve')
        ? await tx.timeEntry.count({ where: { status: 'submitted', userId: { not: ctx.user!.id } } })
        : null,
      openMaintenanceCount: can('maintenance.read')
        ? await tx.maintenanceOrder.count({ where: { status: { in: ['open', 'planned', 'in_progress'] } } })
        : null,
      overdueMaintenanceCount: can('maintenance.read')
        ? await tx.maintenanceOrder.count({
            where: { status: { in: ['open', 'planned', 'in_progress'] }, dueDate: { lt: toDbDate(todayInZurich()) } },
          })
        : null,
      myOpenTaskCount: can('tasks.read')
        ? await tx.task.count({ where: { assigneeId: ctx.user!.id, status: { in: ['open', 'in_progress'] } } })
        : null,
      myOverdueTaskCount: can('tasks.read')
        ? await tx.task.count({
            where: { assigneeId: ctx.user!.id, status: { in: ['open', 'in_progress'] }, dueDate: { lt: toDbDate(todayInZurich()) } },
          })
        : null,
      enabledModules: t.enabledModules
        .map((key) => registry.get(key)!)
        .filter((m) => !m.alwaysEnabled)
        .map((m) => ({ key: m.key, name: m.name })),
      recentActivity: can('core.audit.read') ? (await this.auditPage(tx, 1, 8)).items : null,
    }));
  }

  async members(ctx: FloweraRequestContext): Promise<Member[]> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const rows = await tx.membership.findMany({
        include: { user: { select: USER_COLUMNS }, role: true },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((m) => ({
        id: m.id,
        userId: m.userId,
        email: m.user.email,
        displayName: m.user.displayName,
        roleId: m.roleId,
        roleName: m.role.name,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
      }));
    });
  }

  /**
   * Schutz gegen Rechteausweitung: Nur wer alle Berechtigungen der alten und der neuen
   * Rolle selbst besitzt, darf eine Mitgliedschaft ändern. Eigene Mitgliedschaft und
   * der letzte aktive Administrator sind geschützt.
   */
  async updateMember(ctx: FloweraRequestContext, membershipId: string, input: UpdateMemberInput): Promise<void> {
    const t = tenantOf(ctx);
    if (membershipId === t.membershipId) throw forbidden('SELF_CHANGE', 'Die eigene Mitgliedschaft kann nicht geändert werden');
    await this.db.run(t.id, async (tx) => {
      await lockTenant(tx, t.id);
      const membership = await tx.membership.findUnique({ where: { id: membershipId }, include: { role: true } });
      if (!membership) throw notFound('Mitgliedschaft nicht gefunden');
      this.assertCanGrant(t, membership.role.permissions);
      if (input.roleId) {
        const role = await tx.role.findUnique({ where: { id: input.roleId } });
        if (!role) throw unprocessable('Rolle nicht gefunden', { roleId: 'Ungültige Rolle' });
        this.assertCanGrant(t, role.permissions);
      }
      await tx.membership.update({ where: { id: membershipId }, data: input });
      const admins = await tx.membership.count({ where: { status: 'active', role: { key: 'admin', isSystem: true } } });
      if (admins === 0) throw conflict('LAST_ADMIN', 'Mindestens eine aktive Person mit Administration ist erforderlich');
      await this.audit.tenant(tx, ctx, {
        action: 'member.update',
        objectType: 'membership',
        objectId: membershipId,
        metadata: { fields: Object.keys(input), ...(input.roleId ? { roleId: input.roleId } : {}) },
      });
    });
  }

  async roles(ctx: FloweraRequestContext): Promise<Role[]> {
    return this.db.run(tenantOf(ctx).id, async (tx) => {
      const rows = await tx.role.findMany({
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        include: { _count: { select: { memberships: true } } },
      });
      return rows.map((r) => ({
        id: r.id,
        key: r.key,
        name: r.name,
        description: r.description,
        permissions: r.permissions,
        isSystem: r.isSystem,
        memberCount: r._count.memberships,
      }));
    });
  }

  permissionCatalog() {
    return registry.modules
      .filter((m) => m.status === 'available' && m.permissions.length > 0)
      .map((m) => ({ moduleKey: m.key, moduleName: m.name, permissions: m.permissions }));
  }

  async createRole(ctx: FloweraRequestContext, input: RoleInput): Promise<{ id: string }> {
    const t = tenantOf(ctx);
    const permissions = this.validatePermissions(t, input.permissions);
    return this.db.run(t.id, async (tx) => {
      const role = await tx.role.create({
        data: { tenantId: t.id, name: input.name, description: input.description, permissions, isSystem: false },
      });
      await this.audit.tenant(tx, ctx, { action: 'role.create', objectType: 'role', objectId: role.id, metadata: { permissions } });
      return { id: role.id };
    });
  }

  async updateRole(ctx: FloweraRequestContext, roleId: string, input: RoleInput): Promise<void> {
    const t = tenantOf(ctx);
    const permissions = this.validatePermissions(t, input.permissions);
    await this.db.run(t.id, async (tx) => {
      const role = await this.mutableRole(tx, t, roleId);
      if (role.id === t.roleId) throw forbidden('SELF_CHANGE', 'Die eigene Rolle kann nicht geändert werden');
      await tx.role.update({ where: { id: roleId }, data: { name: input.name, description: input.description, permissions } });
      await this.audit.tenant(tx, ctx, { action: 'role.update', objectType: 'role', objectId: roleId, metadata: { permissions } });
    });
  }

  async deleteRole(ctx: FloweraRequestContext, roleId: string): Promise<void> {
    const t = tenantOf(ctx);
    await this.db.run(t.id, async (tx) => {
      await this.mutableRole(tx, t, roleId);
      if ((await tx.membership.count({ where: { roleId } })) > 0) {
        throw conflict('ROLE_IN_USE', 'Die Rolle ist noch Personen zugewiesen');
      }
      await tx.role.delete({ where: { id: roleId } });
      await this.audit.tenant(tx, ctx, { action: 'role.delete', objectType: 'role', objectId: roleId });
    });
  }

  async auditEvents(ctx: FloweraRequestContext, page: number, pageSize: number): Promise<Paginated<AuditEvent>> {
    return this.db.run(tenantOf(ctx).id, (tx) => this.auditPage(tx, page, pageSize));
  }

  private async auditPage(tx: Tx, page: number, pageSize: number): Promise<Paginated<AuditEvent>> {
    const [total, rows] = await Promise.all([
      tx.auditEvent.count(),
      tx.auditEvent.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => Boolean(id)))];
    // RLS: Nur Mitglieder dieses Mandanten sind sichtbar; Flowera Studio Personen nicht.
    const users = await tx.user.findMany({ where: { id: { in: actorIds } }, select: USER_COLUMNS });
    const names = new Map(users.map((u) => [u.id, u.displayName]));
    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: r.id,
        action: r.action,
        objectType: r.objectType,
        objectId: r.objectId,
        result: r.result,
        actor: r.actorUserId ? (names.get(r.actorUserId) ?? (r.scope === 'platform' ? 'Flowera Studio' : null)) : null,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  private validatePermissions(t: TenantContext, requested: string[]): string[] {
    const known = new Set(registry.allPermissionKeys());
    const unique = [...new Set(requested)];
    const unknown = unique.filter((p) => p === ALL_PERMISSIONS || !known.has(p));
    if (unknown.length) throw unprocessable('Unbekannte Berechtigungen', { permissions: unknown.join(', ') });
    this.assertCanGrant(t, unique);
    return unique.sort();
  }

  private assertCanGrant(t: TenantContext, permissions: readonly string[]): void {
    const required = expandPermissions(permissions, registry.allPermissionKeys());
    const missing = required.filter((p) => !t.permissions.includes(p));
    if (missing.length) {
      throw forbidden('PRIVILEGE_ESCALATION', 'Sie können nur Berechtigungen vergeben, die Sie selbst besitzen');
    }
  }

  private async mutableRole(tx: Tx, t: TenantContext, roleId: string) {
    const role = await tx.role.findUnique({ where: { id: roleId } });
    if (!role) throw notFound('Rolle nicht gefunden');
    if (role.isSystem) throw forbidden('SYSTEM_ROLE', 'Systemrollen können nicht verändert werden');
    this.assertCanGrant(t, role.permissions);
    return role;
  }
}

export function tenantOf(ctx: FloweraRequestContext): TenantContext {
  if (!ctx.tenant) throw new Error('Mandantenkontext fehlt');
  return ctx.tenant;
}

/** Recht vorhanden und zugehöriges Modul aktiv (für optionale Zusatzdaten). */
export function tenantCan(t: TenantContext, permission: string): boolean {
  return t.enabledModules.includes(registry.moduleOfPermission(permission) ?? '') && hasPermission(t.permissions, permission);
}

/** Serialisiert konkurrierende Änderungen an Mitgliedschaften eines Mandanten. */
async function lockTenant(tx: Tx, tenantId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 0))`;
}
