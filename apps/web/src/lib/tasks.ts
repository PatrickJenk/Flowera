import 'server-only';
import type { TenantContextInfo } from '@flowera/contracts';
import { bookableProjectOptions } from './projects';
import { can } from './tenant';

/** Projekte für den Aufgabenbezug: geplante und aktive, sofern Projekte gelesen werden dürfen. */
export async function taskProjectOptions(slug: string, ctx: TenantContextInfo): Promise<Array<{ id: string; name: string }>> {
  return can(ctx, 'projects.read') ? bookableProjectOptions(slug) : [];
}
