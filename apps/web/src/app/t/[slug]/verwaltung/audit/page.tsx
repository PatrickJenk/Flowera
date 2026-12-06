import type { AuditEvent, Paginated } from '@flowera/contracts';
import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import { AuditTable } from '@/components/audit-table';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Audit Log' };

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const result = await apiGet<Paginated<AuditEvent>>(`/t/${slug}/audit-events?page=${page}&pageSize=25`);
  if (!result.ok) return <ErrorPage status={result.status} />;
  return (
    <>
      <PageHeader
        title="Audit Log"
        description="Nachvollziehbare Änderungen in Ihrem Unternehmen, inklusive Konfigurationsänderungen durch Flowera."
      />
      <Card>
        <AuditTable data={result.data} baseHref={`/t/${slug}/verwaltung/audit`} />
      </Card>
    </>
  );
}
