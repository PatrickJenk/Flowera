import { type TimeEntry, type TimeEntryList, formatMinutes, timeEntryTargetLabel } from '@flowera/contracts';
import { Alert, Card, EmptyState, PageHeader, Table, Td, Th, buttonClass, cx } from '@flowera/ui';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { TimeStatusBadge } from '@/components/status-badges';
import { OwnEntryActions, ReviewActions } from '@/components/time-entry-actions';
import { TimeEntryForm } from '@/components/time-entry-form';
import { TimeExportForm } from '@/components/time-export-form';
import { addDays, isIsoDate, mondayOf, todayInZurich } from '@/lib/dates';
import { formatDay, formatDayShort } from '@/lib/format';
import { bookableOrderOptions } from '@/lib/maintenance';
import { bookableProjectOptions } from '@/lib/projects';
import { apiGet } from '@/lib/server-api';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Zeiterfassung' };

type Search = { woche?: string; ansicht?: string; projekt?: string; auftrag?: string; bearbeiten?: string };

export default async function TimePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'time.entries.own')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'time.entries.own')} />;
  const canReview = can(ctx.data, 'time.entries.approve');
  const base = `/t/${slug}/zeiterfassung`;
  const reviewView = canReview && search.ansicht === 'freigaben';

  const pending = canReview ? await apiGet<TimeEntryList>(`/t/${slug}/time-entries?scope=all&status=submitted&pageSize=200`) : null;
  const pendingItems = pending?.ok ? pending.data.items.filter((e) => e.person.userId !== ctx.data.user.id) : [];

  const tabs = canReview && (
    <nav aria-label="Ansicht" className="mb-6 flex gap-1 border-b border-border">
      {[
        { href: base, label: 'Meine Zeiten', active: !reviewView },
        { href: `${base}?ansicht=freigaben`, label: `Freigaben (${pendingItems.length})`, active: reviewView },
      ].map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? 'page' : undefined}
          className={cx(
            '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
            tab.active ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );

  if (reviewView) {
    return (
      <>
        <PageHeader title="Zeiterfassung" description="Eingereichte Zeiten prüfen. Eigene Einträge prüft eine andere Person." />
        {tabs}
        <Card>
          {pendingItems.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="size-8" />}
              title="Keine offenen Freigaben"
              description="Alle eingereichten Zeiten sind geprüft."
            />
          ) : (
            <Table caption={`Offene Freigaben, ${pendingItems.length} Einträge`}>
              <thead>
                <tr>
                  <Th>Person</Th>
                  <Th>Datum</Th>
                  <Th className="hidden md:table-cell">Projekt / Auftrag</Th>
                  <Th>Tätigkeit</Th>
                  <Th className="text-right">Dauer</Th>
                  <Th className="text-right">Aktion</Th>
                </tr>
              </thead>
              <tbody>
                {pendingItems.map((e) => (
                  <tr key={e.id}>
                    <Td className="font-medium text-ink">{e.person.displayName}</Td>
                    <Td className="whitespace-nowrap text-muted">{formatDayShort(e.date)}</Td>
                    <Td className="hidden text-muted md:table-cell">{timeEntryTargetLabel(e)}</Td>
                    <Td>{e.description}</Td>
                    <Td className="text-right font-mono tabular-nums">{formatMinutes(e.minutes)}</Td>
                    <Td className="text-right">
                      <ReviewActions slug={slug} id={e.id} label={`${e.person.displayName}, ${formatDayShort(e.date)}`} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </>
    );
  }

  const today = todayInZurich();
  const monday = mondayOf(isIsoDate(search.woche) ? search.woche : today);
  const sunday = addDays(monday, 6);
  const weekHref = (start: string) => `${base}?woche=${start}`;
  const [entries, projects, orders, editing] = await Promise.all([
    apiGet<TimeEntryList>(`/t/${slug}/time-entries?from=${monday}&to=${sunday}&pageSize=200`),
    bookableProjectOptions(slug),
    bookableOrderOptions(slug, ctx.data, search.auftrag),
    search.bearbeiten ? apiGet<TimeEntry>(`/t/${slug}/time-entries/${encodeURIComponent(search.bearbeiten)}`) : null,
  ]);
  if (!entries.ok) return <ErrorPage status={entries.status} message={entries.error.message} />;
  const { items, totalMinutes } = entries.data;
  const editEntry = editing?.ok && editing.data.person.userId === ctx.data.user.id ? editing.data : undefined;
  const editable = (e: TimeEntry) => e.status === 'draft' || e.status === 'rejected';
  const defaultDate = today >= monday && today <= sunday ? today : sunday < today ? sunday : today;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const perDay = new Map(days.map((d) => [d, items.filter((e) => e.date === d).reduce((s, e) => s + e.minutes, 0)]));
  const cancelHref = weekHref(monday);

  return (
    <>
      <PageHeader
        title="Zeiterfassung"
        description="Arbeitszeit pro Projekt oder Instandhaltungsauftrag erfassen und zur Freigabe einreichen."
      />
      {tabs}
      <Card title={editEntry ? 'Zeiteintrag bearbeiten' : 'Zeit erfassen'} className="mb-6">
        {editEntry?.status === 'rejected' && editEntry.rejectReason && (
          <div className="mb-4">
            <Alert tone="warning" title="Zurückgewiesen">
              {editEntry.rejectReason}
            </Alert>
          </div>
        )}
        <TimeEntryForm
          key={editEntry?.id ?? 'neu'}
          slug={slug}
          projects={projects}
          orders={orders}
          today={today}
          defaultDate={defaultDate}
          defaultProjectId={search.projekt}
          defaultOrderId={search.auftrag}
          entry={editEntry && editable(editEntry) ? editEntry : undefined}
          cancelHref={cancelHref}
        />
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">
            Woche {formatDayShort(monday)} bis {formatDayShort(sunday)}
          </h2>
          <nav aria-label="Woche wählen" className="flex gap-2">
            <Link href={weekHref(addDays(monday, -7))} className={buttonClass('secondary', 'sm')}>
              <ChevronLeft className="size-4" aria-hidden />
              Vorherige
            </Link>
            <Link href={weekHref(mondayOf(today))} className={buttonClass('ghost', 'sm')}>
              Aktuelle Woche
            </Link>
            {addDays(monday, 7) <= today && (
              <Link href={weekHref(addDays(monday, 7))} className={buttonClass('secondary', 'sm')}>
                Nächste
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </nav>
        </div>
        <ul className="mb-4 grid grid-cols-7 gap-1 text-center text-xs" aria-label="Stunden pro Tag">
          {days.map((d) => (
            <li key={d} className={cx('rounded-md border border-border px-1 py-2', d === today && 'border-primary')}>
              <span className="block text-muted">{formatDay(d).split(',')[0]}</span>
              <span className="block font-mono font-medium text-ink tabular-nums">{formatMinutes(perDay.get(d) ?? 0)}</span>
            </li>
          ))}
        </ul>
        {items.length === 0 ? (
          <EmptyState
            icon={<Clock className="size-8" />}
            title="Keine Zeit in dieser Woche"
            description="Erfasste Zeiten erscheinen hier."
          />
        ) : (
          <Table caption={`Zeiteinträge der Woche, Total ${formatMinutes(totalMinutes)} Stunden`}>
            <thead>
              <tr>
                <Th>Datum</Th>
                <Th className="hidden md:table-cell">Projekt / Auftrag</Th>
                <Th>Tätigkeit</Th>
                <Th className="text-right">Dauer</Th>
                <Th>Status</Th>
                <Th className="text-right">Aktion</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id} className={cx(editEntry?.id === e.id && 'bg-surface-muted')}>
                  <Td className="whitespace-nowrap text-muted">{formatDay(e.date)}</Td>
                  <Td className="hidden text-muted md:table-cell">{timeEntryTargetLabel(e)}</Td>
                  <Td>
                    {e.description}
                    {e.status === 'rejected' && e.rejectReason && (
                      <span className="mt-0.5 block text-xs text-danger">Grund: {e.rejectReason}</span>
                    )}
                  </Td>
                  <Td className="text-right font-mono tabular-nums">{formatMinutes(e.minutes)}</Td>
                  <Td>
                    <TimeStatusBadge status={e.status} />
                  </Td>
                  <Td className="text-right">
                    {editable(e) ? (
                      <OwnEntryActions
                        slug={slug}
                        id={e.id}
                        editHref={`${cancelHref}&bearbeiten=${e.id}`}
                        label={`${formatDayShort(e.date)}, ${e.description}`}
                      />
                    ) : (
                      <span className="text-xs text-muted">
                        {e.reviewedBy ? `geprüft von ${e.reviewedBy.displayName}` : 'wartet auf Freigabe'}
                      </span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <Td className="font-semibold text-ink">Total</Td>
                <Td className="hidden md:table-cell" />
                <Td />
                <Td className="text-right font-mono font-semibold text-ink tabular-nums">{formatMinutes(totalMinutes)}</Td>
                <Td />
                <Td />
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>
      <TimeExportForm
        slug={slug}
        from={`${today.slice(0, 8)}01`}
        to={today}
        canExportAll={can(ctx.data, 'time.entries.read') || canReview}
      />
    </>
  );
}
