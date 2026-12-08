import { MAINTENANCE_PRIORITY_LABELS, MAINTENANCE_TYPE_LABELS, type MaintenancePlanDetail, formatInterval } from '@flowera/contracts';
import { Badge, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { MaintenancePlanForm } from '@/components/maintenance-plan-form';
import { PlanGenerateButton } from '@/components/plan-generate-button';
import { MaintenanceStatusBadge } from '@/components/status-badges';
import { parentOptions } from '@/lib/assets';
import { formatDateTime, formatDayShort } from '@/lib/format';
import { assigneeOptions } from '@/lib/maintenance';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Wartungsplan' };

export default async function MaintenancePlanPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([
    getTenantContext(slug),
    apiGet<MaintenancePlanDetail>(`/t/${slug}/maintenance-plans/${encodeURIComponent(id)}`),
  ]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const plan = result.data;
  const canWrite = ctx.ok && can(ctx.data, 'maintenance.write');
  const canDelete = ctx.ok && can(ctx.data, 'maintenance.delete') && plan.orders.length === 0;
  const [assets, people] = canWrite && ctx.ok ? await Promise.all([parentOptions(slug), assigneeOptions(slug, ctx.data)]) : [[], []];
  const base = `/t/${slug}/instandhaltung/plaene`;

  const details: Array<[string, React.ReactNode]> = [
    ['Anlage', `${plan.asset.number} · ${plan.asset.name}`],
    ['Rhythmus', formatInterval(plan.intervalValue, plan.intervalUnit)],
    ['Erste Fälligkeit', formatDayShort(plan.startDate)],
    ['Vorlauf', `${plan.leadDays} Tage`],
    ['Art', MAINTENANCE_TYPE_LABELS[plan.type]],
    ['Priorität', MAINTENANCE_PRIORITY_LABELS[plan.priority]],
    ['Zuständig', plan.assignee?.displayName],
    ['Beschreibung', plan.description],
  ];

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/instandhaltung`} className="hover:underline">
          Instandhaltung
        </Link>{' '}
        /{' '}
        <Link href={base} className="hover:underline">
          Wartungspläne
        </Link>{' '}
        / Plan
      </nav>
      <PageHeader
        eyebrow={`Wartungsplan · ${formatInterval(plan.intervalValue, plan.intervalUnit)}`}
        title={plan.title}
        description={`Erfasst ${formatDateTime(plan.createdAt)} · geändert ${formatDateTime(plan.updatedAt)}`}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            {plan.isDemo && <Badge>Demodaten</Badge>}
            {plan.active ? <Badge tone="success">Aktiv</Badge> : <Badge tone="warning">Pausiert</Badge>}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Plan bearbeiten' : 'Plan'} className="lg:col-span-2">
          {canWrite ? (
            <MaintenancePlanForm slug={slug} assets={assets} people={people} plan={plan} defaultStartDate={plan.startDate} />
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
          <Card title="Nächster Termin">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted">Fällig am</dt>
                <dd className="mt-0.5 font-medium text-ink">{formatDayShort(plan.nextDueDate)}</dd>
              </div>
              <div>
                <dt className="text-muted">Auftrag wird erzeugt</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {!plan.active
                    ? 'Nicht, solange der Plan pausiert ist'
                    : plan.openOrder
                      ? 'Sobald der offene Auftrag erledigt ist'
                      : `ab ${formatDayShort(plan.nextGenerationDate)}`}
                </dd>
              </div>
            </dl>
            {canWrite && plan.active && !plan.openOrder && (
              <div className="mt-4">
                <PlanGenerateButton slug={slug} planId={plan.id} label="Auftrag jetzt erzeugen" />
              </div>
            )}
          </Card>
          <Card title="Aufträge aus diesem Plan">
            {plan.orders.length === 0 ? (
              <p className="text-sm text-muted">Noch keine Aufträge erzeugt.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {plan.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2">
                    <Link href={`/t/${slug}/instandhaltung/${o.id}`} className="text-ink underline-offset-2 hover:underline">
                      <span className="font-mono text-xs text-muted">{o.number}</span> fällig {formatDayShort(o.dueDate)}
                    </Link>
                    <MaintenanceStatusBadge status={o.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/maintenance-plans/${plan.id}`}
                redirectTo={base}
                label="Plan löschen"
                confirmText={`«${plan.title}» wird endgültig gelöscht. Pläne mit erzeugten Aufträgen können nur pausiert werden.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
