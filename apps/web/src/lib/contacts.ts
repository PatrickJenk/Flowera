import 'server-only';
import type { Contact, Paginated } from '@flowera/contracts';
import { apiGet } from './server-api';

export async function companyOptions(slug: string): Promise<Array<{ id: string; name: string }>> {
  const result = await apiGet<Paginated<Contact>>(`/t/${slug}/contacts?type=company&pageSize=100&sort=name`);
  return result.ok ? result.data.items.map((c) => ({ id: c.id, name: c.name })) : [];
}
