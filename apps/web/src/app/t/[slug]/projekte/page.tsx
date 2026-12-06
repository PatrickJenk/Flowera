import { PROJECT_STATUS_LABELS, type Paginated, type Project } from '@flowera/contracts';
import { Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { FolderKanban, Plus, Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { ProjectStatusBadge } from '@/components/status-badges';
import { formatDayShort, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Projekte' };

type Search = { q?: string; status?: string; sort?: string; page?: string };

export default async function ProjectsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'status', 'sort', 'page'] as const) if (search[key]) query.set(key, search[key]!);
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<Paginated<Project>>(`/t/${slug}/projects?${query}`)]);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/t/${slug}/projekte`;
  const pageHref = (p: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(p));
    return `${base}?${next}`;
  };
  const filtered = Boolean(search.q || search.status);
  const canWrite = ctx.ok && can(ctx.data, 'projects.write');

  return (
    <>
      <PageHeader
        title="Projekte"
        description="Aufträge und Vorhaben mit Kunde, Status und Laufzeit."
        actions={
          canWrite && (
            <Link href={`${base}/neu`} className={buttonClass('primary')}>
              <Plus className="size-4" aria-hidden />
              Neues Projekt
            </Link>
          )
        }
      />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" role="search" aria-label="Projekte filtern">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
              Suche
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input id="q" name="q" defaultValue={search.q} placeholder="Nummer, Name oder Kunde" className="pl-9" />
            </div>
          </div>
          <div>
            <label htmlFor="status" className="mb-1.5 block text-sm font-medium">
              Status
            </label>
            <Select id="status" name="status" defaultValue={search.status ?? ''}>
              <option value="">Alle</option>
              {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="sort" className="mb-1.5 block text-sm font-medium">
              Sortierung
            </label>
            <Select id="sort" name="sort" defaultValue={search.sort ?? 'number'}>
              <option value="number">Nummer aufsteigend</option>
              <option value="-number">Nummer absteigend</option>
              <option value="name">Name A–Z</option>
              <option value="-createdAt">Neueste zuerst</option>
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
            icon={<FolderKanban className="size-8" />}
            title={filtered ? 'Keine Treffer' : 'Noch keine Projekte'}
            description={filtered ? 'Passen Sie Suche oder Filter an.' : 'Erfassen Sie das erste Projekt.'}
            action={
              !filtered && canWrite ? (
                <Link href={`${base}/neu`} className={buttonClass('primary')}>
                  Projekt erfassen
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table caption={`Projekte, ${total} Einträge`}>
              <thead>
                <tr>
                  <Th>Nummer</Th>
                  <Th>Projekt</Th>
                  <Th>Status</Th>
                  <Th className="hidden md:table-cell">Kunde</Th>
                  <Th className="hidden lg:table-cell">Laufzeit</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-muted">
                    <Td className="whitespace-nowrap font-mono text-xs text-muted">{p.number}</Td>
                    <Td>
                      <Link href={`${base}/${p.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {p.name}
                      </Link>
                      {p.isDemo && (
                        <span className="ml-2">
                          <Badge>Demo</Badge>
                        </span>
                      )}
                    </Td>
                    <Td>
                      <ProjectStatusBadge status={p.status} />
                    </Td>
                    <Td className="hidden text-muted md:table-cell">{p.customer?.name ?? '–'}</Td>
                    <Td className="hidden whitespace-nowrap text-muted lg:table-cell">
                      {p.startDate ? formatDayShort(p.startDate) : '–'} bis {p.endDate ? formatDayShort(p.endDate) : 'offen'}
                    </Td>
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
