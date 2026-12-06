import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config.js';
import type { AuthenticatedUser } from '../common/request-context.js';
import { PlatformDb } from '../db/db.service.js';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const TOUCH_INTERVAL_MS = 60_000;

@Injectable()
export class SessionService {
  readonly cookieName: string;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PlatformDb) private readonly db: PlatformDb,
  ) {
    // __Host- Präfix erzwingt Secure, Path=/ und keine Domain (nur über HTTPS möglich).
    this.cookieName = config.secureCookies ? '__Host-flowera_session' : 'flowera_session';
  }

  async create(userId: string, authMethod: 'oidc' | 'dev', res: Response): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    await this.db.client.session.create({
      data: { tokenHash: hashToken(token), userId, authMethod, expiresAt: new Date(Date.now() + this.config.sessionTtlMs) },
    });
    res.cookie(this.cookieName, token, {
      httpOnly: true,
      secure: this.config.secureCookies,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.sessionTtlMs,
    });
  }

  tokenFrom(req: Request): string | undefined {
    const value = (req.cookies as Record<string, string> | undefined)?.[this.cookieName];
    return typeof value === 'string' && value.length >= 32 && value.length <= 128 ? value : undefined;
  }

  /** Prüft Ablauf, Inaktivität, Widerruf und Benutzerstatus. */
  async resolve(req: Request): Promise<AuthenticatedUser | null> {
    const token = this.tokenFrom(req);
    if (!token) return null;
    const session = await this.db.client.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    const now = Date.now();
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= now ||
      session.lastSeenAt.getTime() + this.config.sessionIdleMs <= now ||
      session.user.status !== 'active'
    ) {
      return null;
    }
    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.db.client.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } });
    }
    const { user } = session;
    return { id: user.id, email: user.email, displayName: user.displayName, isPlatformAdmin: user.isPlatformAdmin, sessionId: session.id };
  }

  async revoke(req: Request, res: Response): Promise<void> {
    const token = this.tokenFrom(req);
    if (token) {
      await this.db.client.session.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
    }
    res.clearCookie(this.cookieName, { httpOnly: true, secure: this.config.secureCookies, sameSite: 'lax', path: '/' });
  }
}
