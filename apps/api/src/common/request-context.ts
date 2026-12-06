import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  isPlatformAdmin: boolean;
  sessionId: string;
}

export interface TenantContext {
  id: string;
  slug: string;
  name: string;
  brandColor: string;
  logoAssetId: string | null;
  membershipId: string;
  roleId: string;
  roleName: string;
  /** Effektive Berechtigungen (aufgelöst, ohne `*`). */
  permissions: string[];
  enabledModules: string[];
}

export interface FloweraRequestContext {
  requestId: string;
  user?: AuthenticatedUser;
  tenant?: TenantContext;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      flowera: FloweraRequestContext;
    }
  }
}

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  req.flowera = { requestId };
  res.setHeader('x-request-id', requestId);
  next();
}
