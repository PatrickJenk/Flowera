import { Alert, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { MaintenancePlanForm } from '@/components/maintenance-plan-form';
import { parentOptions } from '@/lib/assets';
import { todayInZurich } from '@/lib/dates';
import { assigneeOptions } from '@/lib/maintenance';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neuer Wartungsplan' };

export default async function NewMaintenancePlanPage({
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
        /{' '}
        <Link href={`/t/${slug}/instandhaltung/plaene`} className="hover:underline">
          Wartungspläne
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neuer Wartungsplan" />
      <Card className="max-w-3xl">
        {assets.length === 0 ? (
          <Alert tone="info">
            Es sind noch keine Anlagen erfasst.{' '}
            <Link href={`/t/${slug}/anlagen/neu`} className="underline">
              Anlage erfassen
            </Link>
          </Alert>
        ) : (
          <MaintenancePlanForm
            slug={slug}
            assets={assets}
            people={people}
            defaultAssetId={defaultAssetId}
            defaultStartDate={todayInZurich()}
          />
        )}
      </Card>
    </>
  );
}
