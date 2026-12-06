import type { Role } from '@flowera/contracts';
import { PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';
import { RolesManager, type PermissionGroup } from './roles-manager';

export const metadata: Metadata = { title: 'Rollen' };

export default async function RolesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [ctx, roles, catalog] = await Promise.all([
    getTenantContext(slug),
    apiGet<Role[]>(`/t/${slug}/roles`),
    apiGet<PermissionGroup[]>(`/t/${slug}/permissions`),
  ]);
  if (!roles.ok) return <ErrorPage status={roles.status} />;
  if (!ctx.ok || !catalog.ok) return <ErrorPage status={500} />;
  return (
    <>
      <PageHeader
        title="Rollen und Berechtigungen"
        description="Systemrollen sind fest vorgegeben. Eigene Rollen können angepasst werden."
      />
      <RolesManager
        slug={slug}
        roles={roles.data}
        catalog={catalog.data}
        manage={can(ctx.data, 'core.roles.manage')}
        ownPermissions={ctx.data.permissions}
        ownRoleId={ctx.data.role.id}
      />
    </>
  );
}
