import 'server-only';
import { BOOKABLE_PROJECT_STATUS, type Contact, type Paginated, type Project } from '@flowera/contracts';
import { apiGet } from './server-api';

export type Option = { id: string; name: string };

/** Kunden: alle Kontakte (Unternehmen und Personen). */
export async function customerOptions(slug: string): Promise<Option[]> {
  const result = await apiGet<Paginated<Contact>>(`/t/${slug}/contacts?pageSize=100&sort=name`);
  return result.ok ? result.data.items.map((c) => ({ id: c.id, name: c.name })) : [];
}

/** Projekte, auf die Zeit erfasst werden kann (geplant oder aktiv). */
export async function bookableProjectOptions(slug: string): Promise<Option[]> {
  const results = await Promise.all(
    BOOKABLE_PROJECT_STATUS.map((status) => apiGet<Paginated<Project>>(`/t/${slug}/projects?pageSize=100&sort=number&status=${status}`)),
  );
  return results
    .flatMap((r) => (r.ok ? r.data.items : []))
    .sort((a, b) => a.number.localeCompare(b.number, 'de-CH'))
    .map((p) => ({ id: p.id, name: `${p.number} · ${p.name}` }));
}
