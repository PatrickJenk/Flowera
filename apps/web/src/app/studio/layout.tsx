import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { ErrorPage } from '@/components/error-page';
import { getMe } from '@/lib/tenant';

/** Flowera Studio: nur für Plattform-Administratoren (zusätzlich serverseitig in der API erzwungen). */
export default async function StudioLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!me.ok) return <ErrorPage status={me.status} />;
  if (!me.data.isPlatformAdmin) return <ErrorPage status={403} message="Flowera Studio ist nur für Flowera Administratoren zugänglich." />;
  return (
    <AppShell
      homeHref="/studio"
      contextLabel="Bereich"
      contextName="Flowera Studio"
      switchHref={me.data.memberships.length > 0 ? '/auswahl' : undefined}
      sections={[
        {
          items: [
            { href: '/studio', label: 'Mandanten', icon: 'tenants', exact: true },
            { href: '/studio/module', label: 'Module Registry', icon: 'modules' },
          ],
        },
      ]}
      user={{ displayName: me.data.displayName, detail: 'Flowera Administration' }}
    >
      {children}
    </AppShell>
  );
}
