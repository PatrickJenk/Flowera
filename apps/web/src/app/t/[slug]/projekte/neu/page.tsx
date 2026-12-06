import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { ProjectForm } from '@/components/project-form';
import { customerOptions } from '@/lib/projects';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neues Projekt' };

export default async function NewProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'projects.write')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'projects.write')} />;
  const customers = can(ctx.data, 'contacts.read') ? await customerOptions(slug) : [];
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/projekte`} className="hover:underline">
          Projekte
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neues Projekt" />
      <Card className="max-w-3xl">
        <ProjectForm slug={slug} customers={customers} />
      </Card>
    </>
  );
}
