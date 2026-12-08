import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type AuthOptions, type DevLoginInput, type Me, devLoginSchema } from '@flowera/contracts';
import type { Request, Response } from 'express';
import { Authenticated, AuthRateLimited, Public } from '../access/access.decorators.js';
import { AuditService } from '../common/audit.service.js';
import { AppError, notFound } from '../common/errors.js';
import { ZodBody, ZodPipe } from '../common/zod.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PlatformDb } from '../db/db.service.js';
import { OidcService, type OidcLoginState } from './oidc.service.js';
import { SessionService } from './session.service.js';

const OIDC_STATE_COOKIE = 'flowera_oidc';

@ApiTags('Anmeldung')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PlatformDb) private readonly db: PlatformDb,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(OidcService) private readonly oidc: OidcService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Public()
  @Get('options')
  async options(): Promise<AuthOptions> {
    if (!this.config.devAuth) return { oidc: this.oidc.enabled, devLogin: null };
    const users = await this.db.client.user.findMany({
      where: { status: 'active' },
      orderBy: [{ isPlatformAdmin: 'desc' }, { email: 'asc' }],
      take: 50,
      include: { memberships: { where: { status: 'active' }, include: { tenant: true, role: true } } },
    });
    return {
      oidc: this.oidc.enabled,
      devLogin: {
        users: users.map((u) => ({
          email: u.email,
          displayName: u.displayName,
          hint: u.isPlatformAdmin
            ? 'Flowera Studio Administration'
            : u.memberships.map((m) => `${m.tenant.name}: ${m.role.name}`).join(', ') || 'Keine Mitgliedschaft',
        })),
      },
    };
  }

  /** Lokaler Testmodus. Ausserhalb der Entwicklung existiert dieser Endpunkt nicht. */
  @Public()
  @AuthRateLimited()
  @Post('dev-login')
  @HttpCode(204)
  @ZodBody(devLoginSchema)
  async devLogin(
    @Body(new ZodPipe(devLoginSchema)) body: DevLoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    if (!this.config.devAuth) throw notFound();
    const user = await this.db.client.user.findUnique({ where: { email: body.email } });
    if (!user || user.status !== 'active') {
      await this.audit.platformEvent(req.flowera, {
        action: 'auth.login',
        objectType: 'user',
        result: 'denied',
        metadata: { method: 'dev' },
      });
      throw new AppError(401, 'LOGIN_FAILED', 'Anmeldung nicht möglich');
    }
    await this.sessions.create(user.id, 'dev', res);
    await this.audit.platformEvent(
      { ...req.flowera, user },
      { action: 'auth.login', objectType: 'user', objectId: user.id, metadata: { method: 'dev' } },
    );
  }

  @Public()
  @AuthRateLimited()
  @Get('oidc/login')
  async oidcLogin(@Res() res: Response): Promise<void> {
    if (!this.oidc.enabled) throw notFound();
    let login: Awaited<ReturnType<OidcService['startLogin']>>;
    try {
      login = await this.oidc.startLogin();
    } catch {
      // Anbieter nicht erreichbar (Ursache steht im Server-Log): verständlicher Hinweis statt Fehler 500.
      res.redirect(302, `${this.config.webOrigin}/login?fehler=nicht-erreichbar`);
      return;
    }
    const { url, state } = login;
    res.cookie(OIDC_STATE_COOKIE, JSON.stringify(state), {
      httpOnly: true,
      secure: this.config.secureCookies,
      sameSite: 'lax',
      path: '/api/v1/auth/oidc',
      maxAge: 10 * 60_000,
    });
    res.redirect(302, url);
  }

  @Public()
  @AuthRateLimited()
  @Get('oidc/callback')
  async oidcCallback(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (!this.oidc.enabled) throw notFound();
    const fail = (reason: string) => {
      void this.audit.platformEvent(req.flowera, {
        action: 'auth.login',
        objectType: 'user',
        result: 'denied',
        metadata: { method: 'oidc', reason },
      });
      res.redirect(302, `${this.config.webOrigin}/login?fehler=${reason}`);
    };
    res.clearCookie(OIDC_STATE_COOKIE, { path: '/api/v1/auth/oidc' });
    let state: OidcLoginState;
    try {
      const raw = (req.cookies as Record<string, string>)[OIDC_STATE_COOKIE];
      state = JSON.parse(raw ?? '') as OidcLoginState;
      if (!state.state || !state.nonce || !state.codeVerifier) throw new Error('state');
    } catch {
      return fail('sitzung');
    }
    let identity;
    try {
      identity = await this.oidc.finishLogin(req.originalUrl, state);
    } catch {
      return fail('provider');
    }
    // 1. Bereits verknüpfte Identität, 2. Erstverknüpfung über bestätigte E-Mail. Keine Selbstregistrierung.
    let user = await this.db.client.user.findUnique({
      where: { oidcIssuer_oidcSubject: { oidcIssuer: identity.issuer, oidcSubject: identity.subject } },
    });
    if (!user && identity.email && identity.emailVerified) {
      const candidate = await this.db.client.user.findUnique({ where: { email: identity.email } });
      if (candidate && !candidate.oidcSubject) {
        user = await this.db.client.user.update({
          where: { id: candidate.id },
          data: { oidcIssuer: identity.issuer, oidcSubject: identity.subject },
        });
      }
    }
    if (!user || user.status !== 'active') return fail('unbekannt');
    // Zusatzschutz für Flowera Studio: geforderte Authentisierungsmethode (z. B. MFA) im ID Token.
    const requiredAmr = this.config.oidc?.adminRequiredAmr;
    if (user.isPlatformAdmin && requiredAmr && !identity.amr.includes(requiredAmr)) return fail('mfa');
    await this.sessions.create(user.id, 'oidc', res);
    await this.audit.platformEvent(
      { ...req.flowera, user },
      { action: 'auth.login', objectType: 'user', objectId: user.id, metadata: { method: 'oidc' } },
    );
    res.redirect(302, `${this.config.webOrigin}/`);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessions.revoke(req, res);
  }

  @Authenticated()
  @Get('me')
  async me(@Req() req: Request): Promise<Me> {
    const user = req.flowera.user!;
    const memberships = await this.db.client.membership.findMany({
      where: { userId: user.id, status: 'active', tenant: { status: 'active' } },
      include: { tenant: true, role: true },
      orderBy: { tenant: { name: 'asc' } },
    });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isPlatformAdmin: user.isPlatformAdmin,
      memberships: memberships.map((m) => ({
        tenantId: m.tenantId,
        tenantSlug: m.tenant.slug,
        tenantName: m.tenant.name,
        roleName: m.role.name,
      })),
    };
  }
}
