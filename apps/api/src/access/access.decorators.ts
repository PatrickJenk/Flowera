import { SetMetadata } from '@nestjs/common';
import { registry } from '@flowera/module-registry';

export const ACCESS_RULE = 'flowera:access';

export type AccessRule =
  { kind: 'public' } | { kind: 'authenticated' } | { kind: 'platform-admin' } | { kind: 'tenant'; permission: string | null };

/** Ohne Anmeldung erreichbar. */
export const Public = () => SetMetadata(ACCESS_RULE, { kind: 'public' } satisfies AccessRule);
/** Angemeldete Benutzer, ohne Mandantenbezug. */
export const Authenticated = () => SetMetadata(ACCESS_RULE, { kind: 'authenticated' } satisfies AccessRule);
/** Nur Flowera Studio Administratoren. */
export const PlatformAdmin = () => SetMetadata(ACCESS_RULE, { kind: 'platform-admin' } satisfies AccessRule);

/**
 * Mandantenroute unter `/t/:slug`. Prüft aktive Mitgliedschaft, Mandantenstatus,
 * Aktivierung des Moduls der Berechtigung und die Berechtigung selbst.
 * Ohne Berechtigung: jedes aktive Mitglied.
 */
export const TenantAccess = (permission?: string) => {
  if (permission && !registry.moduleOfPermission(permission)) {
    throw new Error(`Unbekannte Berechtigung in @TenantAccess: ${permission}`);
  }
  return SetMetadata(ACCESS_RULE, { kind: 'tenant', permission: permission ?? null } satisfies AccessRule);
};

export const AUTH_RATE_LIMIT = 'flowera:auth-rate-limit';
/** Strengeres Rate Limit für Anmelde-Endpunkte (Throttler "auth"). */
export const AuthRateLimited = () => SetMetadata(AUTH_RATE_LIMIT, true);
