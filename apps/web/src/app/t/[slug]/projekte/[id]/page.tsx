import { type Paginated, type ProjectDetail, type Task, formatMinutes } from '@flowera/contracts';
import { Badge, Card, PageHeader, Stat, buttonClass } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { ProjectForm } from '@/components/project-form';
import { OverdueBadge, ProjectStatusBadge, TaskStatusBadge } from '@/components/status-badges';
import { formatDateTime, formatDayShort, formatNumber } from '@/lib/format';
import { customerOptions } from '@/lib/projects';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Projekt' };

export default async function ProjectDetailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<ProjectDetail>(`/t/${slug}/projects/${encodeURIComponent(id)}`)]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const project = result.data;
  const canWrite = ctx.ok && can(ctx.data, 'projects.write');
  const canDelete = ctx.ok && can(ctx.data, 'projects.delete');
  const canBook = ctx.ok && can(ctx.data, 'time.entries.own') && (project.status === 'planned' || project.status === 'active');
  const customers = canWrite && ctx.ok && can(ctx.data, 'contacts.read') ? await customerOptions(slug) : [];
  // Bisheriger Kunde bleibt wählbar, auch ohne Leserecht auf Kontakte.
  if (project.customer && !customers.some((c) => c.id === project.customer!.id)) customers.unshift(project.customer);
  const base = `/t/${slug}/projekte`;
  const canReadTasks = ctx.ok && can(ctx.data, 'tasks.read');
  const canWriteTasks = ctx.ok && can(ctx.data, 'tasks.write');
  const tasks = canReadTasks ? await apiGet<Paginated<Task>>(`/t/${slug}/tasks?projectId=${project.id}&status=active&pageSize=10`) : null;

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={base} className="hover:underline">
          Projekte
        </Link>{' '}
        / {project.number}
      </nav>
      <PageHeader
        eyebrow={project.number}
        title={project.name}
        description={`Erfasst ${formatDateTime(project.createdAt)} · geändert ${formatDateTime(project.updatedAt)}`}
        actions={
          <span className="flex items-center gap-2">
            {project.isDemo && <Badge>Demodaten</Badge>}
            <ProjectStatusBadge status={project.status} />
            {canBook && (
              <Link href={`/t/${slug}/zeiterfassung?projekt=${project.id}`} className={buttonClass('secondary', 'sm')}>
                Zeit erfassen
              </Link>
            )}
          </span>
        }
      />
      {project.time && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Stat label="Erfasste Zeit" value={formatMinutes(project.time.totalMinutes)} hint="Stunden, alle Status" />
          <Stat label="Freigegeben" value={formatMinutes(project.time.approvedMinutes)} hint="Stunden" />
          <Stat label="Zeiteinträge" value={formatNumber(project.time.entryCount)} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Angaben bearbeiten' : 'Angaben'} className="lg:col-span-2">
          {canWrite ? (
            <ProjectForm slug={slug} customers={customers} project={project} />
          ) : (
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ['Kunde', project.customer?.name],
                ['Start', project.startDate && formatDayShort(project.startDate)],
                ['Ende', project.endDate && formatDayShort(project.endDate)],
                ['Beschreibung', project.description],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted">{label}</dt>
                  <dd className="mt-0.5 font-medium whitespace-pre-line text-ink">{value || '–'}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
        <div className="space-y-6">
          {project.customer && ctx.ok && can(ctx.data, 'contacts.read') && (
            <Card title="Kunde">
              <Link href={`/t/${slug}/kontakte/${project.customer.id}`} className="text-sm text-ink underline-offset-2 hover:underline">
                {project.customer.name}
              </Link>
            </Card>
          )}
          {tasks?.ok && (
            <Card title="Offene Aufgaben">
              {tasks.data.items.length === 0 ? (
                <p className="text-sm text-muted">Keine offenen Aufgaben.</p>
              ) : (
                <ul className="space-y-3">
                  {tasks.data.items.map((t) => (
                    <li key={t.id} className="text-sm">
                      <Link href={`/t/${slug}/aufgaben/${t.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {t.title}
                      </Link>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <TaskStatusBadge status={t.status} />
                        {t.dueDate && formatDayShort(t.dueDate)}
                        {t.overdue && <OverdueBadge />}
                        {t.assignee && <span>· {t.assignee.displayName}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {tasks.data.total > tasks.data.items.length && (
                <p className="mt-3 text-xs text-muted">und {formatNumber(tasks.data.total - tasks.data.items.length)} weitere</p>
              )}
              {canWriteTasks && (
                <Link href={`/t/${slug}/aufgaben/neu?projekt=${project.id}`} className={`${buttonClass('secondary', 'sm')} mt-4`}>
                  Aufgabe erfassen
                </Link>
              )}
            </Card>
          )}
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/projects/${project.id}`}
                redirectTo={base}
                label="Projekt löschen"
                confirmText={`«${project.number} ${project.name}» wird endgültig gelöscht. Projekte mit erfasster Zeit oder Aufgaben können nicht gelöscht werden.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
