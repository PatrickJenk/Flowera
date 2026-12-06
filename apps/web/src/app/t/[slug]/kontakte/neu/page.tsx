import { Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/contact-form';
import { ErrorPage } from '@/components/error-page';
import { companyOptions } from '@/lib/contacts';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Neuer Kontakt' };

export default async function NewContactPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok || !can(ctx.data, 'contacts.write')) return <ErrorPage status={403} />;
  const companies = await companyOptions(slug);
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/kontakte`} className="hover:underline">
          Kontakte
        </Link>{' '}
        / Neu
      </nav>
      <PageHeader title="Neuer Kontakt" />
      <Card className="max-w-3xl">
        <ContactForm slug={slug} companies={companies} />
      </Card>
    </>
  );
}
