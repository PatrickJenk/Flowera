import { MAINTENANCE_TYPE_LABELS, type MaintenanceOrder, type Paginated } from '@flowera/contracts';
import { Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { CalendarClock, Download, Plus, Search, Wrench } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { MaintenanceStatusBadge, OverdueBadge, PriorityBadge } from '@/components/status-badges';
import { formatDayShort, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Instandhaltung' };

type Search = { q?: string; ansicht?: string; sort?: string; page?: string };

/** Ansichten als einfache Auswahl; Standard sind alle nicht erledigten Aufträge. */
const VIEWS: Record<string, { label: string; query: Record<string, string> }> = {
  aktiv: { label: 'Nicht erledigt', query: { status: 'active' } },
  ueberfaellig: { label: 'Überfällig', query: { overdue: 'true' } },
  meine: { label: 'Mir zugewiesen, nicht erledigt', query: { assignee: 'me', status: 'active' } },
  erledigt: { label: 'Erledigt', query: { status: 'done' } },
  alle: { label: 'Alle', query: {} },
};

export default async function MaintenancePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Search>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const view = search.ansicht && VIEWS[search.ansicht] ? search.ansicht : 'aktiv';
  const query = new URLSearchParams(VIEWS[view]!.query);
  if (search.q) query.set('q', search.q);
  if (search.sort) query.set('sort', search.sort);
  if (search.page) query.set('page', search.page);
  const [ctx, result] = await Promise.all([
    getTenantContext(slug),
    apiGet<Paginated<MaintenanceOrder>>(`/t/${slug}/maintenance-orders?${query}`),
  ]);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/t/${slug}/instandhaltung`;
  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    if (search.q) next.set('q', search.q);
    if (search.sort) next.set('sort', search.sort);
    next.set('ansicht', view);
    next.set('page', String(p));
    return `${base}?${next}`;
  };
  const filtered = Boolean(search.q) || view !== 'aktiv';
  // Export mit denselben Filtern, ohne Seiten
  const exportQuery = new URLSearchParams(query);
  exportQuery.delete('page');
  const canWrite = ctx.ok && can(ctx.data, 'maintenance.write');

  return (
    <>
      <PageHeader
        title="Instandhaltung"
        description="Inspektionen, Wartungen und Störungen an Anlagen mit Fälligkeit und Zuständigkeit."
        actions={
          <span className="flex flex-wrap gap-2">
            <Link href={`${base}/plaene`} className={buttonClass('secondary')}>
              <CalendarClock className="size-4" aria-hidden />
              Wartungspläne
            </Link>
            {canWrite && (
              <Link href={`${base}/neu`} className={buttonClass('primary')}>
                <Plus className="size-4" aria-hidden />
                Neuer Auftrag
              </Link>
            )}
          </span>
        }
      />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" role="search" aria-label="Aufträge filtern">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
              Suche
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input id="q" name="q" defaultValue={search.q} placeholder="Auftragsnummer, Titel oder Anlage" className="pl-9" />
            </div>
          </div>
          <div>
            <label htmlFor="ansicht" className="mb-1.5 block text-sm font-medium">
              Ansicht
            </label>
            <Select id="ansicht" name="ansicht" defaultValue={view}>
              {Object.entries(VIEWS).map(([value, v]) => (
                <option key={value} value={value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="sort" className="mb-1.5 block text-sm font-medium">
              Sortierung
            </label>
            <Select id="sort" name="sort" defaultValue={search.sort ?? 'dueDate'}>
              <option value="dueDate">Fälligkeit aufsteigend</option>
              <option value="-dueDate">Fälligkeit absteigend</option>
              <option value="priority">Priorität</option>
              <option value="-number">Neueste zuerst</option>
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
          {total > 0 && (
            <a href={`/api/v1/t/${slug}/maintenance-orders/export?${exportQuery}`} className={buttonClass('ghost')} download>
              <Download className="size-4" aria-hidden />
              CSV
              <span className="sr-only"> der angezeigten Aufträge herunterladen</span>
            </a>
          )}
        </form>

        {items.length === 0 ? (
          <EmptyState
            icon={<Wrench className="size-8" />}
            title={filtered ? 'Keine Treffer' : 'Keine offenen Aufträge'}
            description={filtered ? 'Passen Sie Suche oder Ansicht an.' : 'Alle Aufträge sind erledigt.'}
            action={
              !filtered && canWrite ? (
                <Link href={`${base}/neu`} className={buttonClass('primary')}>
                  Auftrag erfassen
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table caption={`Instandhaltungsaufträge, ${total} Einträge`}>
              <thead>
                <tr>
                  <Th>Nummer</Th>
                  <Th>Auftrag</Th>
                  <Th>Fällig</Th>
                  <Th>Status</Th>
                  <Th className="hidden md:table-cell">Anlage</Th>
                  <Th className="hidden lg:table-cell">Zuständig</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((o) => (
                  <tr key={o.id} className="hover:bg-surface-muted">
                    <Td className="whitespace-nowrap font-mono text-xs text-muted">{o.number}</Td>
                    <Td>
                      <Link href={`${base}/${o.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {o.title}
                      </Link>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted">
                        {MAINTENANCE_TYPE_LABELS[o.type]}
                        {o.priority !== 'normal' && <PriorityBadge priority={o.priority} />}
                        {o.isDemo && <Badge>Demo</Badge>}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="flex flex-col items-start gap-1">
                        {formatDayShort(o.dueDate)}
                        {o.overdue && <OverdueBadge />}
                      </span>
                    </Td>
                    <Td>
                      <MaintenanceStatusBadge status={o.status} />
                    </Td>
                    <Td className="hidden text-muted md:table-cell">
                      <span className="font-mono text-xs">{o.asset.number}</span> {o.asset.name}
                    </Td>
                    <Td className="hidden text-muted lg:table-cell">{o.assignee?.displayName ?? '–'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>
                {formatNumber(total)} {total === 1 ? 'Auftrag' : 'Aufträge'} · Seite {page} von {pages}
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
