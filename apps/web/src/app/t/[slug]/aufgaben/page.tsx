import { type Paginated, type Task } from '@flowera/contracts';
import { Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { ListChecks, Plus, Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { OverdueBadge, TaskPriorityBadge, TaskStatusBadge } from '@/components/status-badges';
import { TaskStatusActions } from '@/components/task-status-actions';
import { formatDayShort, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Aufgaben' };

type Search = { q?: string; ansicht?: string; sort?: string; page?: string };

const VIEWS: Record<string, { label: string; query: Record<string, string> }> = {
  offen: { label: 'Nicht erledigt', query: { status: 'active' } },
  meine: { label: 'Mir zugewiesen, nicht erledigt', query: { assignee: 'me', status: 'active' } },
  ueberfaellig: { label: 'Überfällig', query: { overdue: 'true' } },
  erledigt: { label: 'Erledigt', query: { status: 'done', sort: '-completedAt' } },
  alle: { label: 'Alle', query: {} },
};

export default async function TasksPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const view = search.ansicht && VIEWS[search.ansicht] ? search.ansicht : 'offen';
  const query = new URLSearchParams(VIEWS[view]!.query);
  if (search.q) query.set('q', search.q);
  if (search.sort) query.set('sort', search.sort);
  if (search.page) query.set('page', search.page);
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<Paginated<Task>>(`/t/${slug}/tasks?${query}`)]);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `/t/${slug}/aufgaben`;
  const pageHref = (p: number) => {
    const next = new URLSearchParams();
    if (search.q) next.set('q', search.q);
    if (search.sort) next.set('sort', search.sort);
    next.set('ansicht', view);
    next.set('page', String(p));
    return `${base}?${next}`;
  };
  const filtered = Boolean(search.q) || view !== 'offen';
  const canWrite = ctx.ok && can(ctx.data, 'tasks.write');
  const canReadProjects = ctx.ok && can(ctx.data, 'projects.read');

  return (
    <>
      <PageHeader
        title="Aufgaben"
        description="Was zu tun ist, wer zuständig ist und bis wann."
        actions={
          canWrite && (
            <Link href={`${base}/neu`} className={buttonClass('primary')}>
              <Plus className="size-4" aria-hidden />
              Neue Aufgabe
            </Link>
          )
        }
      />
      <Card>
        <form className="mb-4 flex flex-wrap items-end gap-3" role="search" aria-label="Aufgaben filtern">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
              Suche
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input id="q" name="q" defaultValue={search.q} placeholder="Titel, Beschreibung oder Projekt" className="pl-9" />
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
            <Select id="sort" name="sort" defaultValue={search.sort ?? VIEWS[view]!.query.sort ?? 'dueDate'}>
              <option value="dueDate">Fälligkeit</option>
              <option value="priority">Priorität</option>
              <option value="-createdAt">Neueste zuerst</option>
              <option value="-completedAt">Zuletzt erledigt</option>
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
            icon={<ListChecks className="size-8" />}
            title={filtered ? 'Keine Treffer' : 'Keine offenen Aufgaben'}
            description={filtered ? 'Passen Sie Suche oder Ansicht an.' : 'Alles erledigt.'}
            action={
              !filtered && canWrite ? (
                <Link href={`${base}/neu`} className={buttonClass('primary')}>
                  Aufgabe erfassen
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table caption={`Aufgaben, ${total} Einträge`}>
              <thead>
                <tr>
                  <Th>Aufgabe</Th>
                  <Th>Fällig</Th>
                  <Th>Status</Th>
                  <Th className="hidden lg:table-cell">Zuständig</Th>
                  {canWrite && (
                    <Th>
                      <span className="sr-only">Aktion</span>
                    </Th>
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id} className="hover:bg-surface-muted">
                    <Td>
                      <Link href={`${base}/${t.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {t.title}
                      </Link>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        {t.project &&
                          (canReadProjects ? (
                            <Link href={`/t/${slug}/projekte/${t.project.id}`} className="hover:underline">
                              {t.project.number} · {t.project.name}
                            </Link>
                          ) : (
                            <span>
                              {t.project.number} · {t.project.name}
                            </span>
                          ))}
                        {t.priority !== 'normal' && <TaskPriorityBadge priority={t.priority} />}
                        {t.isDemo && <Badge>Demo</Badge>}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="flex flex-col items-start gap-1">
                        {t.dueDate ? formatDayShort(t.dueDate) : '–'}
                        {t.overdue && <OverdueBadge />}
                      </span>
                    </Td>
                    <Td>
                      <TaskStatusBadge status={t.status} />
                    </Td>
                    <Td className="hidden text-muted lg:table-cell">{t.assignee?.displayName ?? '–'}</Td>
                    {canWrite && (
                      <Td className="whitespace-nowrap">
                        <TaskStatusActions slug={slug} id={t.id} title={t.title} status={t.status} compact />
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
            <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>
                {formatNumber(total)} {total === 1 ? 'Aufgabe' : 'Aufgaben'} · Seite {page} von {pages}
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
