import type { AuditEvent, ConfigState, Member, Role, TenantModuleState, TenantStatus } from '@flowera/contracts';
import { Badge, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuditTable } from '@/components/audit-table';
import { ErrorPage } from '@/components/error-page';
import { TEMPLATE_LABELS, formatDate } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { ConfigPanel } from './config-panel';
import { MembersPanel, ModulesPanel, SettingsPanel } from './panels';

export const metadata: Metadata = { title: 'Mandant' };

export interface TenantDetail {
  tenant: {
    id: string;
    slug: string;
    name: string;
    templateKey: string;
    status: TenantStatus;
    brandColor: string;
    isDemo: boolean;
    createdAt: string;
  };
  modules: TenantModuleState[];
  roles: Role[];
  members: Member[];
  audit: AuditEvent[];
}

export default async function TenantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [result, config] = await Promise.all([
    apiGet<TenantDetail>(`/studio/tenants/${encodeURIComponent(id)}`),
    apiGet<ConfigState>(`/studio/tenants/${encodeURIComponent(id)}/config`),
  ]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const { tenant, modules, roles, members, audit } = result.data;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href="/studio" className="hover:underline">
          Mandanten
        </Link>{' '}
        / {tenant.name}
      </nav>
      <PageHeader
        title={tenant.name}
        description={`${TEMPLATE_LABELS[tenant.templateKey] ?? tenant.templateKey} · /t/${tenant.slug} · erstellt ${formatDate(tenant.createdAt)}`}
        actions={
          <span className="flex gap-2">
            {tenant.isDemo && <Badge>Demo</Badge>}
            {tenant.status === 'active' ? <Badge tone="success">Aktiv</Badge> : <Badge tone="danger">Gesperrt</Badge>}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <SettingsPanel tenant={tenant} />
        <ModulesPanel tenantId={tenant.id} modules={modules} />
        {config.ok && <ConfigPanel key={config.data.currentVersion} tenantId={tenant.id} state={config.data} modules={modules} />}
        <div className="lg:col-span-2">
          <MembersPanel tenantId={tenant.id} members={members} roles={roles} />
        </div>
        <Card title="Plattform-Audit" className="lg:col-span-2">
          <p className="mb-3 text-sm text-muted">
            Konfigurationsänderungen durch Flowera. Fachliche Ereignisse des Kunden sind hier bewusst nicht sichtbar.
          </p>
          <AuditTable data={{ items: audit }} />
        </Card>
      </div>
    </>
  );
}
