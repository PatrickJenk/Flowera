import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AssetForm } from '@/components/asset-form';
import { ErrorPage } from '@/components/error-page';
import { parentOptions } from '@/lib/assets';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neue Anlage' };

export default async function NewAssetPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ parent?: string }>;
}) {
  const { slug } = await params;
  const { parent } = await searchParams;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'assets.write')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'assets.write')} />;
  const parents = await parentOptions(slug);
  const defaultParentId = parents.some((p) => p.id === parent) ? parent : undefined;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/anlagen`} className="hover:underline">
          Anlagen
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neue Anlage" />
      <Card className="max-w-3xl">
        <AssetForm slug={slug} parents={parents} defaultParentId={defaultParentId} />
      </Card>
    </>
  );
}
