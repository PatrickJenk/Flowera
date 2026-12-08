import { MAINTENANCE_TYPE_LABELS, type MaintenancePlan, type Paginated, formatInterval } from '@flowera/contracts';
import { Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { CalendarClock, Plus, Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { PlanGenerateButton } from '@/components/plan-generate-button';
import { MaintenanceStatusBadge } from '@/components/status-badges';
import { formatDayShort, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Wartungspläne' };

type Search = { q?: string; status?: string; page?: string };

export default async function MaintenancePlansPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Search>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const status = search.status === 'aktiv' || search.status === 'pausiert' ? search.status : 'alle';
  const query = new URLSearchParams();
  if (search.q) query.set('q', search.q);
  if (status !== 'alle') query.set('active', String(status === 'aktiv'));
  if (search.page) query.set('page', search.page);
  const [ctx, result] = await Promise.all([
    getTenantContext(slug),
    apiGet<Paginated<MaintenancePlan>>(`/t/${slug}/maintenance-plans?${query}`),
  ]);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/t/${slug}/instandhaltung/plaene`;
  const canWrite = ctx.ok && can(ctx.data, 'maintenance.write');
  const filtered = Boolean(search.q) || status !== 'alle';
  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    if (search.q) next.set('q', search.q);
    next.set('status', status);
    next.set('page', String(p));
    return `${base}?${next}`;
  };

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/instandhaltung`} className="hover:underline">
          Instandhaltung
        </Link>{' '}
        / Wartungspläne
      </nav>
      <PageHeader
        title="Wartungspläne"
        description="Wiederkehrende Inspektionen und Wartungen. Fällige Aufträge werden automatisch stündlich erzeugt."
        actions={
          canWrite && (
            <Link href={`${base}/neu`} className={buttonClass('primary')}>
              <Plus className="size-4" aria-hidden />
              Neuer Wartungsplan
            </Link>
          )
        }
      />
      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <form className="flex flex-1 flex-wrap items-end gap-3" role="search" aria-label="Wartungspläne filtern">
            <div className="min-w-56 flex-1">
              <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
                Suche
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
                <Input id="q" name="q" defaultValue={search.q} placeholder="Titel oder Anlage" className="pl-9" />
              </div>
            </div>
            <div>
              <label htmlFor="status" className="mb-1.5 block text-sm font-medium">
                Status
              </label>
              <Select id="status" name="status" defaultValue={status}>
                <option value="alle">Alle</option>
                <option value="aktiv">Aktiv</option>
                <option value="pausiert">Pausiert</option>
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
          {canWrite && <PlanGenerateButton slug={slug} label="Fällige Pläne jetzt prüfen" />}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="size-8" />}
            title={filtered ? 'Keine Treffer' : 'Noch keine Wartungspläne'}
            description={filtered ? 'Passen Sie Suche oder Status an.' : 'Ein Plan erzeugt Aufträge in einem festen Rhythmus.'}
            action={
              !filtered && canWrite ? (
                <Link href={`${base}/neu`} className={buttonClass('primary')}>
                  Wartungsplan erfassen
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table caption={`Wartungspläne, ${total} Einträge`}>
              <thead>
                <tr>
                  <Th>Plan</Th>
                  <Th>Rhythmus</Th>
                  <Th>Nächste Fälligkeit</Th>
                  <Th className="hidden md:table-cell">Anlage</Th>
                  <Th className="hidden lg:table-cell">Offener Auftrag</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-muted">
                    <Td>
                      <Link href={`${base}/${p.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {p.title}
                      </Link>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted">
                        {MAINTENANCE_TYPE_LABELS[p.type]}
                        {!p.active && <Badge tone="warning">Pausiert</Badge>}
                        {p.isDemo && <Badge>Demo</Badge>}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">{formatInterval(p.intervalValue, p.intervalUnit)}</Td>
                    <Td className="whitespace-nowrap">
                      {formatDayShort(p.nextDueDate)}
                      {p.active && !p.openOrder && (
                        <span className="block text-xs text-muted">Auftrag ab {formatDayShort(p.nextGenerationDate)}</span>
                      )}
                    </Td>
                    <Td className="hidden text-muted md:table-cell">
                      <span className="font-mono text-xs">{p.asset.number}</span> {p.asset.name}
                    </Td>
                    <Td className="hidden lg:table-cell">
                      {p.openOrder ? (
                        <Link
                          href={`/t/${slug}/instandhaltung/${p.openOrder.id}`}
                          className="flex items-center gap-2 text-sm hover:underline"
                        >
                          <span className="font-mono text-xs">{p.openOrder.number}</span>
                          <MaintenanceStatusBadge status={p.openOrder.status} />
                        </Link>
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>
                {formatNumber(total)} {total === 1 ? 'Plan' : 'Pläne'} · Seite {page} von {pages}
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
