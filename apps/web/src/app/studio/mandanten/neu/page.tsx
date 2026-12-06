import type { IndustryTemplate, ModuleManifest } from '@flowera/module-registry';
import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';
import { NewTenantForm } from './new-tenant-form';

export const metadata: Metadata = { title: 'Neuer Mandant' };

export default async function NewTenantPage() {
  const catalog = await apiGet<{ modules: ModuleManifest[]; templates: IndustryTemplate[] }>('/studio/modules');
  if (!catalog.ok) return <ErrorPage status={catalog.status} />;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href="/studio" className="hover:underline">
          Mandanten
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neuer Mandant" description="Kundenumgebung aus einer Branchenvorlage erstellen." />
      <Card className="max-w-3xl">
        <NewTenantForm templates={catalog.data.templates} modules={catalog.data.modules} />
      </Card>
    </>
  );
}
