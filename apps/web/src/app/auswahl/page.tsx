import { Card, EmptyState, buttonClass } from '@flowera/ui';
import { Building2, ChevronRight, LayoutGrid } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { LogoutButton } from '@/components/logout-button';
import { getMe } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Unternehmen wählen' };

export default async function SelectPage() {
  const me = await getMe();
  if (!me.ok) return <ErrorPage status={me.status} />;
  const { memberships, isPlatformAdmin, displayName } = me.data;
  return (
    <main id="inhalt" className="mx-auto max-w-xl px-4 py-12">
      <Image src="/brand/flowera-logo.svg" alt="Flowera" width={350} height={120} priority className="mx-auto mb-8 h-auto w-36" />
      <h1 className="text-xl font-semibold text-ink">Willkommen, {displayName}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Wählen Sie den Bereich, in dem Sie arbeiten möchten.</p>
      <Card>
        {memberships.length === 0 && !isPlatformAdmin ? (
          <EmptyState
            title="Kein Zugang eingerichtet"
            description="Ihr Konto ist noch keinem Unternehmen zugeordnet. Bitte wenden Sie sich an Ihre Administration."
          />
        ) : (
          <ul className="-my-2 divide-y divide-border">
            {isPlatformAdmin && (
              <li>
                <Link href="/studio" className="flex items-center gap-3 py-3 hover:text-primary">
                  <LayoutGrid className="size-5 text-subtle" aria-hidden />
                  <span className="flex-1">
                    <span className="block font-medium">Flowera Studio</span>
                    <span className="block text-xs text-muted">Mandanten und Module verwalten</span>
                  </span>
                  <ChevronRight className="size-4 text-subtle" aria-hidden />
                </Link>
              </li>
            )}
            {memberships.map((m) => (
              <li key={m.tenantId}>
                <Link href={`/t/${m.tenantSlug}`} className="flex items-center gap-3 py-3 hover:text-primary">
                  <Building2 className="size-5 text-subtle" aria-hidden />
                  <span className="flex-1">
                    <span className="block font-medium">{m.tenantName}</span>
                    <span className="block text-xs text-muted">{m.roleName}</span>
                  </span>
                  <ChevronRight className="size-4 text-subtle" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <LogoutButton className={buttonClass('ghost', 'sm', 'mt-4')} />
    </main>
  );
}
