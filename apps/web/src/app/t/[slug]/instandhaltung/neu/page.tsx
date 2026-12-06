import { Alert, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { MaintenanceForm } from '@/components/maintenance-form';
import { parentOptions } from '@/lib/assets';
import { todayInZurich } from '@/lib/dates';
import { assigneeOptions } from '@/lib/maintenance';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neuer Auftrag' };

export default async function NewMaintenanceOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ anlage?: string }>;
}) {
  const { slug } = await params;
  const { anlage } = await searchParams;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'maintenance.write')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'maintenance.write')} />;
  const [assets, people] = await Promise.all([parentOptions(slug), assigneeOptions(slug, ctx.data)]);
  const defaultAssetId = assets.some((a) => a.id === anlage) ? anlage : undefined;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/instandhaltung`} className="hover:underline">
          Instandhaltung
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neuer Auftrag" />
      <Card className="max-w-3xl">
        {assets.length === 0 ? (
          <Alert tone="info">
            Es sind noch keine Anlagen erfasst. Aufträge beziehen sich immer auf eine Anlage.{' '}
            <Link href={`/t/${slug}/anlagen/neu`} className="underline">
              Anlage erfassen
            </Link>
          </Alert>
        ) : (
          <MaintenanceForm slug={slug} assets={assets} people={people} defaultAssetId={defaultAssetId} defaultDueDate={todayInZurich()} />
        )}
      </Card>
    </>
  );
}
