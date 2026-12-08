import { z } from 'zod';

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

const envSchema = z.object({
  // Fehlt NODE_ENV, gilt die strengste Einstellung (fail closed).
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url(),
  DATABASE_APP_URL: z.string().startsWith('postgresql://'),
  DATABASE_PLATFORM_URL: z.string().startsWith('postgresql://'),
  FLOWERA_DEV_AUTH: z.enum(['enabled', 'disabled']).default('disabled'),
  OIDC_ISSUER: z.url().optional(),
  OIDC_CLIENT_ID: z.string().min(1).optional(),
  OIDC_CLIENT_SECRET: z.string().min(1).optional(),
  /** Claim für die E-Mail-Bestätigung; Entra ID: z. B. `xms_edov` (siehe docs/ENTRA_ID.md). */
  OIDC_EMAIL_VERIFIED_CLAIM: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/)
    .default('email_verified'),
  /** Falls gesetzt: Plattform-Administratoren brauchen diesen Wert im `amr` Claim (z. B. `mfa`). */
  OIDC_ADMIN_REQUIRED_AMR: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,40}$/)
    .optional(),
  SESSION_TTL_HOURS: z.coerce.number().min(1).max(24).default(12),
  SESSION_IDLE_MINUTES: z.coerce
    .number()
    .min(5)
    .max(24 * 60)
    .default(120),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(10),
  TRUST_PROXY: z.string().default('loopback'),
  /** Intervall des Hintergrundjobs für Wartungspläne in Minuten; 0 schaltet ihn aus (Standard in Tests). */
  MAINTENANCE_SCHEDULER_MINUTES: z.coerce.number().int().min(0).max(1440).optional(),
});

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  host: string;
  port: number;
  webOrigin: string;
  secureCookies: boolean;
  databaseAppUrl: string;
  databasePlatformUrl: string;
  devAuth: boolean;
  oidc: {
    issuer: string;
    clientId: string;
    clientSecret: string;
    emailVerifiedClaim: string;
    adminRequiredAmr: string | null;
  } | null;
  sessionTtlMs: number;
  sessionIdleMs: number;
  rateLimitPerMinute: number;
  authRateLimitPerMinute: number;
  trustProxy: string;
  /** 0 = aus. */
  maintenanceSchedulerMinutes: number;
}

export class ConfigError extends Error {}

/** Liest und prüft die Konfiguration. Unsichere Kombinationen verhindern den Start. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new ConfigError(`Ungültige Konfiguration: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  const e = parsed.data;
  const oidcValues = [e.OIDC_ISSUER, e.OIDC_CLIENT_ID, e.OIDC_CLIENT_SECRET];
  if (oidcValues.some(Boolean) && !oidcValues.every(Boolean)) {
    throw new ConfigError('OIDC_ISSUER, OIDC_CLIENT_ID und OIDC_CLIENT_SECRET müssen gemeinsam gesetzt sein');
  }
  const oidc =
    e.OIDC_ISSUER && e.OIDC_CLIENT_ID && e.OIDC_CLIENT_SECRET
      ? {
          issuer: e.OIDC_ISSUER,
          clientId: e.OIDC_CLIENT_ID,
          clientSecret: e.OIDC_CLIENT_SECRET,
          emailVerifiedClaim: e.OIDC_EMAIL_VERIFIED_CLAIM,
          adminRequiredAmr: e.OIDC_ADMIN_REQUIRED_AMR ?? null,
        }
      : null;
  const devAuth = e.FLOWERA_DEV_AUTH === 'enabled';
  if (devAuth) {
    if (e.NODE_ENV === 'production') throw new ConfigError('FLOWERA_DEV_AUTH ist nur mit NODE_ENV=development oder test erlaubt');
    if (!LOOPBACK.has(e.API_HOST)) throw new ConfigError('FLOWERA_DEV_AUTH erfordert API_HOST auf Loopback (127.0.0.1)');
  }
  const webOrigin = new URL(e.WEB_ORIGIN).origin;
  if (e.NODE_ENV === 'production') {
    if (!oidc) throw new ConfigError('Produktion erfordert eine OIDC Konfiguration');
    if (!webOrigin.startsWith('https://')) throw new ConfigError('Produktion erfordert HTTPS für WEB_ORIGIN');
  }
  if (!oidc && !devAuth) throw new ConfigError('Keine Anmeldemethode konfiguriert (OIDC oder FLOWERA_DEV_AUTH)');
  return {
    env: e.NODE_ENV,
    host: e.API_HOST,
    port: e.API_PORT,
    webOrigin,
    secureCookies: webOrigin.startsWith('https://'),
    databaseAppUrl: e.DATABASE_APP_URL,
    databasePlatformUrl: e.DATABASE_PLATFORM_URL,
    devAuth,
    oidc,
    sessionTtlMs: e.SESSION_TTL_HOURS * 3_600_000,
    sessionIdleMs: e.SESSION_IDLE_MINUTES * 60_000,
    rateLimitPerMinute: e.RATE_LIMIT_PER_MINUTE,
    authRateLimitPerMinute: e.AUTH_RATE_LIMIT_PER_MINUTE,
    trustProxy: e.TRUST_PROXY,
    maintenanceSchedulerMinutes: e.MAINTENANCE_SCHEDULER_MINUTES ?? (e.NODE_ENV === 'test' ? 0 : 60),
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
