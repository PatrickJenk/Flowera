import type { Me } from '@flowera/contracts';
import { redirect } from 'next/navigation';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';

/** Einstieg: Weiterleitung je nach Rolle und Anzahl Mitgliedschaften. */
export default async function Home() {
  const me = await apiGet<Me>('/auth/me');
  if (!me.ok) return <ErrorPage status={me.status} message={me.error.message} />;
  if (me.data.isPlatformAdmin && me.data.memberships.length === 0) redirect('/studio');
  if (!me.data.isPlatformAdmin && me.data.memberships.length === 1) redirect(`/t/${me.data.memberships[0]!.tenantSlug}`);
  redirect('/auswahl');
}
