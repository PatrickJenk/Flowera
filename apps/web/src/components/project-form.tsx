'use client';
import { PROJECT_STATUS_LABELS, type Project, type ProjectStatus } from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  customers: Array<{ id: string; name: string }>;
  project?: Project;
}

const STATUSES = Object.entries(PROJECT_STATUS_LABELS) as Array<[ProjectStatus, string]>;

/** Projekt erfassen und bearbeiten; Validierung serverseitig mit gemeinsamen Contracts. */
export function ProjectForm({ slug, customers, project }: Props) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = {
      number: data.number,
      name: data.name,
      description: data.description,
      status: data.status,
      customerId: data.customerId || null,
      startDate: data.startDate ?? '',
      endDate: data.endDate ?? '',
    };
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (project) {
        await apiSend('PATCH', `/t/${slug}/projects/${project.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<Project>('POST', `/t/${slug}/projects`, body);
        router.push(`/t/${slug}/projekte/${created.id}`);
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
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Projektnummer" error={errors.number} required hint="Eindeutig, z. B. P-2026-003">
          {(p) => <Input {...p} name="number" defaultValue={project?.number} maxLength={30} autoComplete="off" />}
        </Field>
        <Field label="Status" error={errors.status}>
          {(p) => (
            <Select {...p} name="status" defaultValue={project?.status ?? 'planned'}>
              {STATUSES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Projektname" error={errors.name} required className="sm:col-span-2">
          {(p) => <Input {...p} name="name" defaultValue={project?.name} maxLength={160} autoComplete="off" />}
        </Field>
        <Field label="Kunde" error={errors.customerId} hint="Optional" className="sm:col-span-2">
          {(p) => (
            <Select {...p} name="customerId" defaultValue={project?.customer?.id ?? ''}>
              <option value="">Kein Kunde</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Start" error={errors.startDate}>
          {(p) => <Input {...p} name="startDate" type="date" defaultValue={project?.startDate ?? ''} />}
        </Field>
        <Field label="Ende" error={errors.endDate}>
          {(p) => <Input {...p} name="endDate" type="date" defaultValue={project?.endDate ?? ''} />}
        </Field>
        <Field label="Beschreibung" error={errors.description} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="description" defaultValue={project?.description ?? ''} maxLength={4000} />}
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {project ? 'Speichern' : 'Projekt erfassen'}
        </Button>
        {!project && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
