import {
  BOOKABLE_MAINTENANCE_STATUS,
  MAINTENANCE_FINAL_STATUS,
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type MaintenanceOrder,
  formatMinutes,
} from '@flowera/contracts';
import { Badge, Card, PageHeader, buttonClass } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { MaintenanceForm } from '@/components/maintenance-form';
import { MaintenanceStatusActions } from '@/components/maintenance-status-actions';
import { MaintenanceStatusBadge, OverdueBadge, PriorityBadge } from '@/components/status-badges';
import { parentOptions } from '@/lib/assets';
import { formatDateTime, formatDayShort } from '@/lib/format';
import { assigneeOptions } from '@/lib/maintenance';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Auftrag' };

export default async function MaintenanceOrderPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([
    getTenantContext(slug),
    apiGet<MaintenanceOrder>(`/t/${slug}/maintenance-orders/${encodeURIComponent(id)}`),
  ]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const order = result.data;
  const final = MAINTENANCE_FINAL_STATUS.includes(order.status);
  const canWrite = ctx.ok && can(ctx.data, 'maintenance.write') && !final;
  const canDelete = ctx.ok && can(ctx.data, 'maintenance.delete') && order.status === 'open';
  const [assets, people] = canWrite && ctx.ok ? await Promise.all([parentOptions(slug), assigneeOptions(slug, ctx.data)]) : [[], []];
  const base = `/t/${slug}/instandhaltung`;

  const details: Array<[string, React.ReactNode]> = [
    ['Art', MAINTENANCE_TYPE_LABELS[order.type]],
    ['Priorität', MAINTENANCE_PRIORITY_LABELS[order.priority]],
    ['Fällig am', formatDayShort(order.dueDate)],
    ['Zuständig', order.assignee?.displayName],
    ['Beschreibung', order.description],
  ];

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={base} className="hover:underline">
          Instandhaltung
        </Link>{' '}
        / {order.number}
      </nav>
      <PageHeader
        eyebrow={`${MAINTENANCE_TYPE_LABELS[order.type]} · ${order.number}`}
        title={order.title}
        description={`Erfasst ${formatDateTime(order.createdAt)} · geändert ${formatDateTime(order.updatedAt)}`}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            {order.isDemo && <Badge>Demodaten</Badge>}
            {order.priority !== 'normal' && <PriorityBadge priority={order.priority} />}
            {order.overdue && <OverdueBadge />}
            <MaintenanceStatusBadge status={order.status} />
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Angaben bearbeiten' : 'Angaben'} className="lg:col-span-2">
          {canWrite ? (
            <MaintenanceForm slug={slug} assets={assets} people={people} order={order} defaultDueDate={order.dueDate} />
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
            {ctx.ok && can(ctx.data, 'maintenance.write') ? (
              <MaintenanceStatusActions slug={slug} id={order.id} status={order.status} />
            ) : (
              <MaintenanceStatusBadge status={order.status} />
            )}
            {final && (
              <dl className="mt-4 space-y-3 text-sm">
                {order.completedAt && (
                  <div>
                    <dt className="text-muted">Abgeschlossen</dt>
                    <dd className="mt-0.5 font-medium text-ink">
                      {formatDateTime(order.completedAt)}, {order.completedBy?.displayName ?? '–'}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-muted">{order.status === 'completed' ? 'Ergebnis' : 'Begründung'}</dt>
                  <dd className="mt-0.5 font-medium whitespace-pre-line text-ink">{order.resultNote ?? '–'}</dd>
                </div>
              </dl>
            )}
          </Card>
          <Card title="Anlage">
            {ctx.ok && can(ctx.data, 'assets.read') ? (
              <Link href={`/t/${slug}/anlagen/${order.asset.id}`} className="text-sm text-ink underline-offset-2 hover:underline">
                <span className="font-mono text-xs text-muted">{order.asset.number}</span> {order.asset.name}
              </Link>
            ) : (
              <p className="text-sm text-ink">
                <span className="font-mono text-xs text-muted">{order.asset.number}</span> {order.asset.name}
              </p>
            )}
          </Card>
          {order.time && (
            <Card title="Arbeitszeit">
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-muted">Gebucht</dt>
                <dd className="text-right font-mono text-ink tabular-nums">{formatMinutes(order.time.totalMinutes)} h</dd>
                <dt className="text-muted">Davon freigegeben</dt>
                <dd className="text-right font-mono text-ink tabular-nums">{formatMinutes(order.time.approvedMinutes)} h</dd>
              </dl>
              <p className="mt-1 text-xs text-muted">
                {order.time.entryCount === 1 ? '1 Zeiteintrag' : `${order.time.entryCount} Zeiteinträge`}
              </p>
              {ctx.ok && can(ctx.data, 'time.entries.own') && BOOKABLE_MAINTENANCE_STATUS.includes(order.status) && (
                <Link href={`/t/${slug}/zeiterfassung?auftrag=${order.id}`} className={buttonClass('secondary', 'sm', 'mt-3')}>
                  Zeit buchen
                </Link>
              )}
            </Card>
          )}
          {order.plan && (
            <Card title="Wartungsplan">
              <Link href={`${base}/plaene/${order.plan.id}`} className="text-sm text-ink underline-offset-2 hover:underline">
                {order.plan.title}
              </Link>
              <p className="mt-1 text-xs text-muted">Dieser Auftrag wurde aus dem Plan erzeugt.</p>
            </Card>
          )}
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/maintenance-orders/${order.id}`}
                redirectTo={base}
                label="Auftrag löschen"
                confirmText={`«${order.number} ${order.title}» wird endgültig gelöscht. Nur offene Aufträge ohne gebuchte Zeit können gelöscht werden; sonst bitte abbrechen.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
