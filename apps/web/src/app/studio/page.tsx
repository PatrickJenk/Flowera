import type { TenantSummary } from '@flowera/contracts';
import { Badge, Card, EmptyState, PageHeader, Stat, Table, Td, Th, buttonClass } from '@flowera/ui';
import { Building2, Plus, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { TEMPLATE_LABELS, formatDate, formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Studio' };

export default async function StudioHome() {
  const result = await apiGet<TenantSummary[]>('/studio/tenants');
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const tenants = result.data;
  const active = tenants.filter((t) => t.status === 'active').length;
  const members = tenants.reduce((sum, t) => sum + t.memberCount, 0);
  return (
    <>
      <PageHeader
        eyebrow="Flowera Studio"
        title="Mandanten"
        description="Kundenumgebungen erstellen, konfigurieren und betreuen."
        actions={
          <Link href="/studio/mandanten/neu" className={buttonClass('primary')}>
            <Plus className="size-4" aria-hidden />
            Neuer Mandant
          </Link>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Mandanten" value={formatNumber(tenants.length)} icon={<Building2 className="size-4" />} />
        <Stat label="Aktiv" value={formatNumber(active)} />
        <Stat label="Benutzerzugänge" value={formatNumber(members)} icon={<Users className="size-4" />} />
      </div>
      <Card>
        {tenants.length === 0 ? (
          <EmptyState title="Noch keine Mandanten" description="Erstellen Sie die erste Kundenumgebung aus einer Branchenvorlage." />
        ) : (
          <Table caption="Mandanten">
            <thead>
              <tr>
                <Th>Unternehmen</Th>
                <Th>Vorlage</Th>
                <Th className="hidden md:table-cell">Module</Th>
                <Th className="hidden sm:table-cell">Benutzer</Th>
                <Th>Status</Th>
                <Th className="hidden lg:table-cell">Erstellt</Th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-surface-muted">
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: t.brandColor }} />
                      <span>
                        <Link href={`/studio/mandanten/${t.id}`} className="font-medium underline-offset-2 hover:underline">
                          {t.name}
                        </Link>
                        <span className="block font-mono text-xs text-muted">{t.slug}</span>
                      </span>
                    </span>
                  </Td>
                  <Td className="text-muted">{TEMPLATE_LABELS[t.templateKey] ?? t.templateKey}</Td>
                  <Td className="hidden md:table-cell">{t.enabledModules.length ? t.enabledModules.join(', ') : '–'}</Td>
                  <Td className="hidden tabular-nums sm:table-cell">{t.memberCount}</Td>
                  <Td>{t.status === 'active' ? <Badge tone="success">Aktiv</Badge> : <Badge tone="danger">Gesperrt</Badge>}</Td>
                  <Td className="hidden text-muted lg:table-cell">{formatDate(t.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
