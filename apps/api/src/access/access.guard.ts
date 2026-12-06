import { type CanActivate, type ExecutionContext, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { expandPermissions, hasPermission, registry } from '@flowera/module-registry';
import type { Request } from 'express';
import { SessionService } from '../auth/session.service.js';
import { AuditService } from '../common/audit.service.js';
import { forbidden } from '../common/errors.js';
import type { AuthenticatedUser, TenantContext } from '../common/request-context.js';
import { PlatformDb } from '../db/db.service.js';
import { ACCESS_RULE, type AccessRule } from './access.decorators.js';

/**
 * Zentrale, serverseitige Zugriffskontrolle. Routen ohne Zugriffsregel werden
 * verweigert (fail closed).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger('Access');

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PlatformDb) private readonly db: PlatformDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [context.getHandler(), context.getClass()]);
    const req = context.switchToHttp().getRequest<Request>();
    if (!rule) {
      this.logger.error(`Route ohne Zugriffsregel: ${req.method} ${req.route?.path}`);
      throw forbidden();
    }
    if (rule.kind === 'public') return true;

    const user = await this.sessions.resolve(req);
    if (!user) throw new UnauthorizedException();
    req.flowera.user = user;

    if (rule.kind === 'authenticated') return true;
    if (rule.kind === 'platform-admin') {
      if (user.isPlatformAdmin) return true;
      await this.deny(req, user, 'platform', null, 'NOT_PLATFORM_ADMIN');
      throw forbidden();
    }

    const slug = req.params.slug;
    const tenant = typeof slug === 'string' ? await this.resolveTenant(user.id, slug) : null;
    if (!tenant) {
      // Gleiche Antwort für unbekannte und fremde Mandanten: keine Rückschlüsse möglich.
      await this.deny(req, user, 'tenant', null, 'NO_MEMBERSHIP');
      throw forbidden();
    }
    if (tenant === 'suspended') {
      await this.deny(req, user, 'tenant', null, 'TENANT_SUSPENDED');
      throw forbidden('TENANT_SUSPENDED', 'Dieser Mandant ist gesperrt');
    }
    if (rule.permission) {
      const moduleKey = registry.moduleOfPermission(rule.permission);
      if (!moduleKey || !tenant.enabledModules.includes(moduleKey)) {
        await this.deny(req, user, 'tenant', tenant.id, 'MODULE_DISABLED');
        throw forbidden('MODULE_DISABLED', 'Dieses Modul ist für Ihr Unternehmen nicht aktiviert');
      }
      if (!hasPermission(tenant.permissions, rule.permission)) {
        await this.deny(req, user, 'tenant', tenant.id, 'MISSING_PERMISSION');
        throw forbidden();
      }
    }
    req.flowera.tenant = tenant;
    return true;
  }

  private async resolveTenant(userId: string, slug: string): Promise<TenantContext | 'suspended' | null> {
    const membership = await this.db.client.membership.findFirst({
      where: { userId, status: 'active', tenant: { slug } },
      include: { tenant: { include: { modules: { where: { enabled: true } } } }, role: true },
    });
    if (!membership) return null;
    const { tenant, role } = membership;
    if (tenant.status !== 'active') return 'suspended';
    const enabledModules = [...registry.effectiveModules(tenant.modules.map((m) => m.moduleKey))];
    return {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      brandColor: tenant.brandColor,
      logoAssetId: tenant.logoAssetId,
      membershipId: membership.id,
      roleId: role.id,
      roleName: role.name,
      permissions: expandPermissions(role.permissions, registry.allPermissionKeys()),
      enabledModules,
    };
  }

  private async deny(req: Request, user: AuthenticatedUser, area: string, tenantId: string | null, reason: string): Promise<void> {
    await this.audit.platformEvent(
      { requestId: req.flowera.requestId, user },
      {
        action: 'access.denied',
        objectType: area,
        objectId: null,
        tenantId,
        result: 'denied',
        metadata: { reason, method: req.method, route: String(req.route?.path ?? '') },
      },
    );
  }
}
