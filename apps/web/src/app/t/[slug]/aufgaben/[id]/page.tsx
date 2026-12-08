import { TASK_PRIORITY_LABELS, type Task } from '@flowera/contracts';
import { Badge, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { OverdueBadge, TaskPriorityBadge, TaskStatusBadge } from '@/components/status-badges';
import { TaskForm } from '@/components/task-form';
import { TaskStatusActions } from '@/components/task-status-actions';
import { formatDateTime, formatDayShort } from '@/lib/format';
import { assigneeOptions } from '@/lib/maintenance';
import { apiGet } from '@/lib/server-api';
import { taskProjectOptions } from '@/lib/tasks';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Aufgabe' };

export default async function TaskPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<Task>(`/t/${slug}/tasks/${encodeURIComponent(id)}`)]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const task = result.data;
  const canWrite = ctx.ok && can(ctx.data, 'tasks.write');
  const canDelete = ctx.ok && can(ctx.data, 'tasks.delete');
  const [projects, people] =
    canWrite && ctx.ok ? await Promise.all([taskProjectOptions(slug, ctx.data), assigneeOptions(slug, ctx.data)]) : [[], []];
  const base = `/t/${slug}/aufgaben`;

  const details: Array<[string, React.ReactNode]> = [
    ['Zuständig', task.assignee?.displayName],
    ['Fällig am', task.dueDate && formatDayShort(task.dueDate)],
    ['Projekt', task.project && `${task.project.number} · ${task.project.name}`],
    ['Priorität', TASK_PRIORITY_LABELS[task.priority]],
    ['Beschreibung', task.description],
  ];

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={base} className="hover:underline">
          Aufgaben
        </Link>{' '}
        / Aufgabe
      </nav>
      <PageHeader
        title={task.title}
        description={`Erfasst ${formatDateTime(task.createdAt)}${task.createdBy ? ` von ${task.createdBy.displayName}` : ''} · geändert ${formatDateTime(task.updatedAt)}`}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            {task.isDemo && <Badge>Demodaten</Badge>}
            {task.priority !== 'normal' && <TaskPriorityBadge priority={task.priority} />}
            {task.overdue && <OverdueBadge />}
            <TaskStatusBadge status={task.status} />
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Angaben bearbeiten' : 'Angaben'} className="lg:col-span-2">
          {canWrite ? (
            <TaskForm slug={slug} projects={projects} people={people} task={task} />
          ) : (
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted">{label}</dt>
                  <dd className="mt-0.5 font-medium whitespace-pre-line text-ink">{value || '–'}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
        <div className="space-y-6">
          <Card title="Status">
            {canWrite ? (
              <TaskStatusActions slug={slug} id={task.id} title={task.title} status={task.status} />
            ) : (
              <TaskStatusBadge status={task.status} />
            )}
            {task.completedAt && (
              <p className="mt-4 text-sm text-muted">
                Erledigt {formatDateTime(task.completedAt)}, {task.completedBy?.displayName ?? '–'}
              </p>
            )}
          </Card>
          {task.project && ctx.ok && can(ctx.data, 'projects.read') && (
            <Card title="Projekt">
              <Link href={`/t/${slug}/projekte/${task.project.id}`} className="text-sm text-ink underline-offset-2 hover:underline">
                <span className="font-mono text-xs text-muted">{task.project.number}</span> {task.project.name}
              </Link>
            </Card>
          )}
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/tasks/${task.id}`}
                redirectTo={base}
                label="Aufgabe löschen"
                confirmText={`«${task.title}» wird endgültig gelöscht.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
