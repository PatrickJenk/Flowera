import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { TaskForm } from '@/components/task-form';
import { assigneeOptions } from '@/lib/maintenance';
import { taskProjectOptions } from '@/lib/tasks';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neue Aufgabe' };

export default async function NewTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ projekt?: string }>;
}) {
  const { slug } = await params;
  const { projekt } = await searchParams;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'tasks.write')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'tasks.write')} />;
  const [projects, people] = await Promise.all([taskProjectOptions(slug, ctx.data), assigneeOptions(slug, ctx.data)]);
  const defaultProjectId = projects.some((p) => p.id === projekt) ? projekt : undefined;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/aufgaben`} className="hover:underline">
          Aufgaben
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neue Aufgabe" />
      <Card className="max-w-3xl">
        <TaskForm
          slug={slug}
          projects={projects}
          people={people}
          defaultProjectId={defaultProjectId}
          defaultAssigneeId={ctx.data.user.id}
        />
      </Card>
    </>
  );
}
