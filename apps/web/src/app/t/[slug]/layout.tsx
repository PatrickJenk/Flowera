import type { ReactNode } from 'react';
import { AppShell, type NavSection } from '@/components/app-shell';
import { ErrorPage } from '@/components/error-page';
import { can, getMe, getTenantContext } from '@/lib/tenant';

export default async function TenantLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [ctx, me] = await Promise.all([getTenantContext(slug), getMe()]);
  if (!ctx.ok) return <ErrorPage status={ctx.status} message={ctx.error.message} />;
  const { tenant, navigation, user, role } = ctx.data;
  const base = `/t/${tenant.slug}`;

  const admin: NavSection['items'] = [];
  if (can(ctx.data, 'core.members.read')) admin.push({ href: `${base}/verwaltung/benutzer`, label: 'Benutzer', icon: 'users' });
  if (can(ctx.data, 'core.roles.read')) admin.push({ href: `${base}/verwaltung/rollen`, label: 'Rollen', icon: 'roles' });
  if (can(ctx.data, 'core.audit.read')) admin.push({ href: `${base}/verwaltung/audit`, label: 'Audit Log', icon: 'audit' });

  const sections: NavSection[] = [
    {
      items: [
        { href: base, label: 'Dashboard', icon: 'dashboard', exact: true },
        ...navigation.map((n) => ({ href: `${base}/${n.path}`, label: n.label, icon: n.icon })),
      ],
    },
    ...(admin.length ? [{ title: 'Verwaltung', items: admin }] : []),
  ];
  const memberships = me.ok ? me.data.memberships.length : 1;

  return (
    <AppShell
      homeHref={base}
      contextLabel="Unternehmen"
      contextName={tenant.name}
      sections={sections}
      user={{ displayName: user.displayName, detail: role.name }}
      switchHref={memberships > 1 || (me.ok && me.data.isPlatformAdmin) ? '/auswahl' : undefined}
      brandColor={tenant.brandColor}
      contextLogoUrl={tenant.logoUrl}
      searchAction={`${base}/suche`}
    >
      {children}
    </AppShell>
  );
}
