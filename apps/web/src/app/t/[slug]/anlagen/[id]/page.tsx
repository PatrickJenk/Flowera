import { ASSET_TYPE_LABELS, type AssetDetail, type MaintenanceOrder, type Paginated } from '@flowera/contracts';
import { Badge, Card, PageHeader, buttonClass } from '@flowera/ui';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AssetForm } from '@/components/asset-form';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { AssetStatusBadge, MaintenanceStatusBadge, OverdueBadge } from '@/components/status-badges';
import { parentOptions } from '@/lib/assets';
import { formatDateTime, formatDayShort } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Anlage' };

const coordinateFormat = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 4, maximumFractionDigits: 6 });

export default async function AssetDetailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<AssetDetail>(`/t/${slug}/assets/${encodeURIComponent(id)}`)]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const asset = result.data;
  const canWrite = ctx.ok && can(ctx.data, 'assets.write');
  const canDelete = ctx.ok && can(ctx.data, 'assets.delete');
  const parents = canWrite ? await parentOptions(slug, asset.id) : [];
  const canSeeOrders = ctx.ok && can(ctx.data, 'maintenance.read');
  const canCreateOrder = ctx.ok && can(ctx.data, 'maintenance.write');
  const orders = canSeeOrders
    ? await apiGet<Paginated<MaintenanceOrder>>(`/t/${slug}/maintenance-orders?assetId=${asset.id}&status=active&pageSize=10`)
    : null;
  const base = `/t/${slug}/anlagen`;
  const hasLocation = asset.latitude !== null && asset.longitude !== null;
  const address = [asset.street, [asset.postalCode, asset.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href={base} className="hover:underline">
              Anlagen
            </Link>
          </li>
          {asset.ancestors.map((a) => (
            <li key={a.id}>
              <span aria-hidden>/ </span>
              <Link href={`${base}/${a.id}`} className="hover:underline">
                {a.number}
              </Link>
            </li>
          ))}
          <li aria-current="page">
            <span aria-hidden>/ </span>
            {asset.number}
          </li>
        </ol>
      </nav>
      <PageHeader
        eyebrow={`${ASSET_TYPE_LABELS[asset.type]} · ${asset.number}`}
        title={asset.name}
        description={`Erfasst ${formatDateTime(asset.createdAt)} · geändert ${formatDateTime(asset.updatedAt)}`}
        actions={
          <span className="flex items-center gap-2">
            {asset.isDemo && <Badge>Demodaten</Badge>}
            <AssetStatusBadge status={asset.status} />
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Angaben bearbeiten' : 'Angaben'} className="lg:col-span-2">
          {canWrite ? (
            <AssetForm slug={slug} parents={parents} asset={asset} />
          ) : (
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ['Übergeordnete Anlage', asset.parent && `${asset.parent.number} · ${asset.parent.name}`],
                ['Adresse', address],
                ['Hersteller', asset.manufacturer],
                ['Modell', asset.model],
                ['Seriennummer', asset.serialNumber],
                ['Inbetriebnahme', asset.commissionedOn && formatDayShort(asset.commissionedOn)],
                ['Bemerkungen', asset.notes],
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
          <Card title={`Unteranlagen (${asset.children.length})`}>
            {asset.children.length === 0 ? (
              <p className="text-sm text-muted">Keine Unteranlagen.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {asset.children.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <Link href={`${base}/${c.id}`} className="text-ink underline-offset-2 hover:underline">
                      <span className="font-mono text-xs text-muted">{c.number}</span> {c.name}
                    </Link>
                    <AssetStatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
            {canWrite && (
              <Link href={`${base}/neu?parent=${asset.id}`} className={`${buttonClass('secondary', 'sm')} mt-4`}>
                <Plus className="size-4" aria-hidden />
                Unteranlage erfassen
              </Link>
            )}
          </Card>
          {orders?.ok && (
            <Card title={`Offene Aufträge (${orders.data.total})`}>
              {orders.data.items.length === 0 ? (
                <p className="text-sm text-muted">Keine offenen Instandhaltungsaufträge.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {orders.data.items.map((o) => (
                    <li key={o.id} className="flex items-start justify-between gap-2">
                      <Link href={`/t/${slug}/instandhaltung/${o.id}`} className="text-ink underline-offset-2 hover:underline">
                        <span className="font-mono text-xs text-muted">{o.number}</span> {o.title}
                      </Link>
                      <span className="flex shrink-0 gap-1">
                        {o.overdue && <OverdueBadge />}
                        <MaintenanceStatusBadge status={o.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {canCreateOrder && (
                  <Link href={`/t/${slug}/instandhaltung/neu?anlage=${asset.id}`} className={buttonClass('secondary', 'sm')}>
                    <Plus className="size-4" aria-hidden />
                    Auftrag erfassen
                  </Link>
                )}
                {canCreateOrder && (
                  <Link href={`/t/${slug}/instandhaltung/plaene/neu?anlage=${asset.id}`} className={buttonClass('secondary', 'sm')}>
                    <Plus className="size-4" aria-hidden />
                    Wartungsplan erfassen
                  </Link>
                )}
              </div>
            </Card>
          )}
          <Card title="Standort">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted">Adresse</dt>
                <dd className="mt-0.5 font-medium text-ink">{address || '–'}</dd>
              </div>
              <div>
                <dt className="text-muted">Koordinaten (WGS84)</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {hasLocation ? `${coordinateFormat.format(asset.latitude!)}, ${coordinateFormat.format(asset.longitude!)}` : '–'}
                </dd>
              </div>
            </dl>
            {/* Bewusst keine eingebettete Karte: externe Kartendienste erst nach Datenschutzprüfung (ADR 0009). */}
          </Card>
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/assets/${asset.id}`}
                redirectTo={base}
                label="Anlage löschen"
                confirmText={`«${asset.number} ${asset.name}» wird endgültig gelöscht. Anlagen mit Unteranlagen oder Instandhaltungsaufträgen können nicht gelöscht werden.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
