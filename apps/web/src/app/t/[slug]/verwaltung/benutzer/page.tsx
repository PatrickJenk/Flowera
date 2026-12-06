import type { Member, Role } from '@flowera/contracts';
import { Alert, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';
import { MembersTable } from './members-table';

export const metadata: Metadata = { title: 'Benutzer' };

export default async function MembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [ctx, members] = await Promise.all([getTenantContext(slug), apiGet<Member[]>(`/t/${slug}/members`)]);
  if (!members.ok || !ctx.ok) return <ErrorPage status={members.ok ? 500 : members.status} />;
  const manage = can(ctx.data, 'core.members.manage');
  const roles = manage && can(ctx.data, 'core.roles.read') ? await apiGet<Role[]>(`/t/${slug}/roles`) : null;

  return (
    <>
      <PageHeader title="Benutzer" description="Personen mit Zugang zu Ihrem Unternehmen." />
      <div className="space-y-4">
        <Alert tone="info">Neue Benutzer richtet Flowera für Sie ein. Die Anmeldung erfolgt über Ihren Identitätsanbieter.</Alert>
        <Card>
          <MembersTable
            slug={slug}
            members={members.data}
            roles={roles?.ok ? roles.data.map((r) => ({ id: r.id, name: r.name })) : []}
            manage={manage && Boolean(roles?.ok)}
            selfId={ctx.data.user.id}
          />
        </Card>
      </div>
    </>
  );
}
