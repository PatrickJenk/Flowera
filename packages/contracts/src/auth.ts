import { z } from 'zod';
import { emailSchema } from './common.js';

export interface AuthOptions {
  oidc: boolean;
  /** Nur im explizit aktivierten lokalen Entwicklungsmodus vorhanden. */
  devLogin: { users: Array<{ email: string; displayName: string; hint: string }> } | null;
}

export const devLoginSchema = z.object({ email: emailSchema });
export type DevLoginInput = z.infer<typeof devLoginSchema>;

export interface MembershipSummary {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  roleName: string;
}

export interface Me {
  id: string;
  email: string;
  displayName: string;
  isPlatformAdmin: boolean;
  memberships: MembershipSummary[];
}
