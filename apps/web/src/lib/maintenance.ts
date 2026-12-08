import 'server-only';
import {
  BOOKABLE_MAINTENANCE_STATUS,
  type MaintenanceOrder,
  type Member,
  type Paginated,
  type TenantContextInfo,
} from '@flowera/contracts';
import { apiGet } from './server-api';
import { can } from './tenant';

export type PersonOption = { id: string; name: string };

/**
 * Aufträge, auf die Zeit gebucht werden kann: alle nicht erledigten, dazu ein vorgewählter
 * (z. B. abgeschlossener Auftrag aus der Detailseite). Ohne Leserecht oder Modul: keine.
 */
export async function bookableOrderOptions(slug: string, ctx: TenantContextInfo, preselectedId?: string): Promise<PersonOption[]> {
  if (!can(ctx, 'maintenance.read')) return [];
  const label = (o: MaintenanceOrder) => `${o.number} · ${o.title} (${o.asset.name})`;
  const result = await apiGet<Paginated<MaintenanceOrder>>(`/t/${slug}/maintenance-orders?status=active&sort=number&pageSize=100`);
  const options = result.ok ? result.data.items.map((o) => ({ id: o.id, name: label(o) })) : [];
  if (preselectedId && !options.some((o) => o.id === preselectedId)) {
    const single = await apiGet<MaintenanceOrder>(`/t/${slug}/maintenance-orders/${encodeURIComponent(preselectedId)}`);
    if (single.ok && BOOKABLE_MAINTENANCE_STATUS.includes(single.data.status))
      options.unshift({ id: single.data.id, name: label(single.data) });
  }
  return options;
}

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
