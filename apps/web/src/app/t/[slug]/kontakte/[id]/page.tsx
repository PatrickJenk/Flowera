import type { Contact } from '@flowera/contracts';
import { Badge, Card, PageHeader } from '@flowera/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/contact-form';
import { DeleteButton } from '@/components/delete-button';
import { ErrorPage } from '@/components/error-page';
import { companyOptions } from '@/lib/contacts';
import { formatDateTime } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Kontakt' };

type Detail = Contact & { persons: Array<{ id: string; name: string }> };

export default async function ContactDetailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const [ctx, result] = await Promise.all([getTenantContext(slug), apiGet<Detail>(`/t/${slug}/contacts/${encodeURIComponent(id)}`)]);
  if (!result.ok) return <ErrorPage status={result.status === 400 ? 404 : result.status} message={result.error.message} />;
  const contact = result.data;
  const canWrite = ctx.ok && can(ctx.data, 'contacts.write');
  const canDelete = ctx.ok && can(ctx.data, 'contacts.delete');
  const companies = canWrite && contact.type === 'person' ? await companyOptions(slug) : [];
  const base = `/t/${slug}/kontakte`;

  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={base} className="hover:underline">
          Kontakte
        </Link>{' '}
        / {contact.name}
      </nav>
      <PageHeader
        title={contact.name}
        description={`${contact.type === 'company' ? 'Unternehmen' : 'Person'} · erfasst ${formatDateTime(contact.createdAt)} · geändert ${formatDateTime(contact.updatedAt)}`}
        actions={contact.isDemo ? <Badge>Demodaten</Badge> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={canWrite ? 'Angaben bearbeiten' : 'Angaben'} className="lg:col-span-2">
          {canWrite ? (
            <ContactForm slug={slug} companies={companies} contact={contact} />
          ) : (
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ['E-Mail', contact.email],
                ['Telefon', contact.phone],
                ['Unternehmen', contact.company?.name],
                [
                  'Adresse',
                  [contact.street, [contact.postalCode, contact.city].filter(Boolean).join(' '), contact.country]
                    .filter(Boolean)
                    .join(', '),
                ],
                ['Notizen', contact.notes],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted">{label}</dt>
                  <dd className="mt-0.5 font-medium text-ink">{value || '–'}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
        <div className="space-y-6">
          {contact.type === 'company' && (
            <Card title="Personen">
              {contact.persons.length === 0 ? (
                <p className="text-sm text-muted">Keine Personen zugeordnet.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {contact.persons.map((p) => (
                    <li key={p.id}>
                      <Link href={`${base}/${p.id}`} className="text-ink underline-offset-2 hover:underline">
                        {p.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {canDelete && (
            <Card title="Löschen">
              <DeleteButton
                path={`/t/${slug}/contacts/${contact.id}`}
                redirectTo={base}
                label="Kontakt löschen"
                confirmText={`«${contact.name}» wird endgültig gelöscht. Dieser Schritt kann nicht rückgängig gemacht werden.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
