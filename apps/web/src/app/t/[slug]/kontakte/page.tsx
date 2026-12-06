import type { Contact, Paginated } from '@flowera/contracts';
import { Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { Building2, Contact as ContactIcon, Plus, Search, User } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Kontakte' };

type Search = { q?: string; type?: string; sort?: string; page?: string };

export default async function ContactsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'type', 'sort', 'page'] as const) if (search[key]) query.set(key, search[key]!);
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<Paginated<Contact>>(`/t/${slug}/contacts?${query}`)]);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/t/${slug}/kontakte`;
  const pageHref = (p: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(p));
    return `${base}?${next}`;
  };
  const filtered = Boolean(search.q || search.type);
  const canWrite = ctx.ok && can(ctx.data, 'contacts.write');

  return (
    <>
      <PageHeader
        title="Kontakte"
        description="Personen und Unternehmen Ihrer Organisation."
        actions={
          canWrite && (
            <Link href={`${base}/neu`} className={buttonClass('primary')}>
              <Plus className="size-4" aria-hidden />
              Neuer Kontakt
            </Link>
          )
        }
      />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" role="search" aria-label="Kontakte filtern">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
              Suche
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input id="q" name="q" defaultValue={search.q} placeholder="Name, E-Mail oder Ort" className="pl-9" />
            </div>
          </div>
          <div>
            <label htmlFor="type" className="mb-1.5 block text-sm font-medium">
              Typ
            </label>
            <Select id="type" name="type" defaultValue={search.type ?? ''}>
              <option value="">Alle</option>
              <option value="company">Unternehmen</option>
              <option value="person">Personen</option>
            </Select>
          </div>
          <div>
            <label htmlFor="sort" className="mb-1.5 block text-sm font-medium">
              Sortierung
            </label>
            <Select id="sort" name="sort" defaultValue={search.sort ?? 'name'}>
              <option value="name">Name A–Z</option>
              <option value="-name">Name Z–A</option>
              <option value="-createdAt">Neueste zuerst</option>
              <option value="createdAt">Älteste zuerst</option>
            </Select>
          </div>
          <button type="submit" className={buttonClass('secondary')}>
            Anwenden
          </button>
          {filtered && (
            <Link href={base} className={buttonClass('ghost')}>
              Zurücksetzen
            </Link>
          )}
        </form>

        {items.length === 0 ? (
          <EmptyState
            icon={<ContactIcon className="size-8" />}
            title={filtered ? 'Keine Treffer' : 'Noch keine Kontakte'}
            description={filtered ? 'Passen Sie Suche oder Filter an.' : 'Erfassen Sie den ersten Kontakt Ihres Unternehmens.'}
            action={
              !filtered && canWrite ? (
                <Link href={`${base}/neu`} className={buttonClass('primary')}>
                  Kontakt erfassen
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table caption={`Kontakte, ${total} Einträge`}>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Typ</Th>
                  <Th className="hidden md:table-cell">Unternehmen</Th>
                  <Th className="hidden sm:table-cell">Ort</Th>
                  <Th className="hidden lg:table-cell">E-Mail</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-muted">
                    <Td>
                      <Link href={`${base}/${c.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {c.name}
                      </Link>
                      {c.isDemo && (
                        <span className="ml-2">
                          <Badge>Demo</Badge>
                        </span>
                      )}
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-1.5 text-muted">
                        {c.type === 'company' ? <Building2 className="size-4" aria-hidden /> : <User className="size-4" aria-hidden />}
                        {c.type === 'company' ? 'Unternehmen' : 'Person'}
                      </span>
                    </Td>
                    <Td className="hidden text-muted md:table-cell">{c.company?.name ?? '–'}</Td>
                    <Td className="hidden whitespace-nowrap text-muted sm:table-cell">
                      {[c.postalCode, c.city].filter(Boolean).join(' ') || '–'}
                    </Td>
                    <Td className="hidden text-muted lg:table-cell">{c.email ?? '–'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>
                {formatNumber(total)} {total === 1 ? 'Eintrag' : 'Einträge'} · Seite {page} von {pages}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link className={buttonClass('secondary', 'sm')} href={pageHref(page - 1)}>
                    Zurück
                  </Link>
                )}
                {page < pages && (
                  <Link className={buttonClass('secondary', 'sm')} href={pageHref(page + 1)}>
                    Weiter
                  </Link>
                )}
              </span>
            </nav>
          </>
        )}
      </Card>
    </>
  );
}
