import 'server-only';
import type { Member, TenantContextInfo } from '@flowera/contracts';
import { apiGet } from './server-api';
import { can } from './tenant';

export type PersonOption = { id: string; name: string };

/**
 * Mögliche zuständige Personen: aktive Mitglieder, sofern die Liste gelesen werden darf,
 * sonst nur die angemeldete Person. Die API prüft die Mitgliedschaft ohnehin serverseitig.
 */
export async function assigneeOptions(slug: string, ctx: TenantContextInfo): Promise<PersonOption[]> {
  const self = { id: ctx.user.id, name: ctx.user.displayName };
  if (!can(ctx, 'core.members.read')) return [self];
  const result = await apiGet<Member[]>(`/t/${slug}/members`);
  if (!result.ok) return [self];
  return result.data
    .filter((m) => m.status === 'active')
    .map((m) => ({ id: m.userId, name: m.displayName }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
}
