'use client';
import type { Contact, ContactType } from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  companies: Array<{ id: string; name: string }>;
  contact?: Contact;
}

/** Erfassen und Bearbeiten; Validierung serverseitig mit gemeinsamen Contracts. */
export function ContactForm({ slug, companies, contact }: Props) {
  const router = useRouter();
  const [type, setType] = useState<ContactType>(contact?.type ?? 'company');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body: Record<string, unknown> = {
      name: data.name,
      email: data.email,
      phone: data.phone,
      street: data.street,
      postalCode: data.postalCode,
      city: data.city,
      country: data.country,
      notes: data.notes,
    };
    if (type === 'person') body.companyId = data.companyId || null;
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (contact) {
        await apiSend('PATCH', `/t/${slug}/contacts/${contact.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<Contact>('POST', `/t/${slug}/contacts`, { ...body, type });
        router.push(`/t/${slug}/kontakte/${created.id}`);
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setMessage({ tone: 'danger', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {!contact && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Typ</legend>
          <div className="flex gap-6">
            {(['company', 'person'] as const).map((value) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="type"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="accent-[var(--color-primary)]"
                />
                {value === 'company' ? 'Unternehmen' : 'Person'}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={type === 'company' ? 'Firmenname' : 'Vor- und Nachname'} error={errors.name} required className="sm:col-span-2">
          {(p) => <Input {...p} name="name" defaultValue={contact?.name} maxLength={160} autoComplete="off" />}
        </Field>
        {type === 'person' && (
          <Field label="Unternehmen" error={errors.companyId} hint="Optional" className="sm:col-span-2">
            {(p) => (
              <Select {...p} name="companyId" defaultValue={contact?.company?.id ?? ''}>
                <option value="">Kein Unternehmen</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="E-Mail" error={errors.email}>
          {(p) => <Input {...p} name="email" type="email" defaultValue={contact?.email ?? ''} autoComplete="off" />}
        </Field>
        <Field label="Telefon" error={errors.phone} hint="z. B. +41 31 123 45 67">
          {(p) => <Input {...p} name="phone" type="tel" defaultValue={contact?.phone ?? ''} autoComplete="off" />}
        </Field>
        <Field label="Strasse" error={errors.street} className="sm:col-span-2">
          {(p) => <Input {...p} name="street" defaultValue={contact?.street ?? ''} />}
        </Field>
        <Field label="PLZ" error={errors.postalCode}>
          {(p) => <Input {...p} name="postalCode" defaultValue={contact?.postalCode ?? ''} inputMode="numeric" />}
        </Field>
        <Field label="Ort" error={errors.city}>
          {(p) => <Input {...p} name="city" defaultValue={contact?.city ?? ''} />}
        </Field>
        <Field label="Land" error={errors.country} hint="Ländercode, z. B. CH">
          {(p) => <Input {...p} name="country" defaultValue={contact?.country ?? 'CH'} maxLength={2} className="uppercase" />}
        </Field>
        <Field label="Notizen" error={errors.notes} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="notes" defaultValue={contact?.notes ?? ''} maxLength={2000} />}
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {contact ? 'Speichern' : 'Kontakt erfassen'}
        </Button>
        {!contact && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
