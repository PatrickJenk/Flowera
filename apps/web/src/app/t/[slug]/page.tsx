import { type DashboardData, formatMinutes } from '@flowera/contracts';
import { Badge, Card, EmptyState, PageHeader, Stat } from '@flowera/ui';
import { Activity, AlertTriangle, CheckCircle2, Clock, Contact, FolderKanban, ListChecks, Puzzle, Users, Wrench } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { AUDIT_LABELS, formatDateTime, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [ctx, dashboard] = await Promise.all([getTenantContext(slug), apiGet<DashboardData>(`/t/${slug}/dashboard`)]);
  if (!dashboard.ok || !ctx.ok) return <ErrorPage status={dashboard.ok ? 500 : dashboard.status} />;
  const d = dashboard.data;
  const firstName = ctx.data.user.displayName.split(' ')[0];

  return (
    <>
      <PageHeader eyebrow={d.tenantName} title={`Guten Tag, ${firstName}`} description="Überblick über Ihr Unternehmen." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Aktive Module" value={formatNumber(d.enabledModules.length)} icon={<Puzzle className="size-4" />} />
        {d.contactCount !== null && <Stat label="Kontakte" value={formatNumber(d.contactCount)} icon={<Contact className="size-4" />} />}
        {d.memberCount !== null && <Stat label="Aktive Benutzer" value={formatNumber(d.memberCount)} icon={<Users className="size-4" />} />}
        {d.openProjectCount !== null && (
          <Stat
            label="Offene Projekte"
            value={formatNumber(d.openProjectCount)}
            hint="Geplant oder aktiv"
            icon={<FolderKanban className="size-4" />}
          />
        )}
        {d.myRecentMinutes !== null && (
          <Stat label="Meine Zeit, 7 Tage" value={formatMinutes(d.myRecentMinutes)} hint="Stunden" icon={<Clock className="size-4" />} />
        )}
        {d.pendingApprovalCount !== null && (
          <Link
            href={`/t/${slug}/zeiterfassung?ansicht=freigaben`}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Stat
              label="Offene Freigaben"
              value={formatNumber(d.pendingApprovalCount)}
              hint="Zeiten prüfen"
              icon={<CheckCircle2 className="size-4" />}
            />
          </Link>
        )}
        {d.myOpenTaskCount !== null && (
          <Link
            href={`/t/${slug}/aufgaben?ansicht=meine`}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Stat
              label="Meine Aufgaben"
              value={formatNumber(d.myOpenTaskCount)}
              hint={d.myOverdueTaskCount ? `Nicht erledigt, davon ${formatNumber(d.myOverdueTaskCount)} überfällig` : 'Nicht erledigt'}
              icon={<ListChecks className="size-4" />}
            />
          </Link>
        )}
        {d.openMaintenanceCount !== null && (
          <Link
            href={`/t/${slug}/instandhaltung`}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Stat
              label="Offene Aufträge"
              value={formatNumber(d.openMaintenanceCount)}
              hint="Instandhaltung, nicht erledigt"
              icon={<Wrench className="size-4" />}
            />
          </Link>
        )}
        {d.overdueMaintenanceCount !== null && d.overdueMaintenanceCount > 0 && (
          <Link
            href={`/t/${slug}/instandhaltung?ansicht=ueberfaellig`}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Stat
              label="Überfällige Aufträge"
              value={formatNumber(d.overdueMaintenanceCount)}
              hint="Fälligkeit überschritten"
              icon={<AlertTriangle className="size-4" />}
            />
          </Link>
        )}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Module" className="lg:col-span-1">
          {d.enabledModules.length === 0 ? (
            <EmptyState title="Keine Module aktiv" description="Module werden von Flowera für Ihr Unternehmen aktiviert." />
          ) : (
            <ul className="space-y-2">
              {d.enabledModules.map((m) => (
                <li key={m.key} className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink">{m.name}</span>
                  <Badge tone="success">Aktiv</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {d.recentActivity && (
          <Card title="Letzte Aktivitäten" className="lg:col-span-2">
            {d.recentActivity.length === 0 ? (
              <EmptyState icon={<Activity className="size-6" />} title="Noch keine Aktivitäten" />
            ) : (
              <ul className="divide-y divide-border">
                {d.recentActivity.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0">
                    <span>
                      <span className="font-medium text-ink">{AUDIT_LABELS[e.action] ?? e.action}</span>
                      {e.actor && <span className="text-muted"> · {e.actor}</span>}
                    </span>
                    <time className="text-xs text-muted" dateTime={e.createdAt}>
                      {formatDateTime(e.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
