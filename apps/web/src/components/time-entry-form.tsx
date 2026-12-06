'use client';
import { type TimeEntry, formatMinutes, parseDuration } from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, buttonClass } from '@flowera/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  projects: Array<{ id: string; name: string }>;
  today: string;
  defaultDate: string;
  defaultProjectId?: string;
  /** Bearbeiten eines bestehenden Eintrags; `cancelHref` führt zurück. */
  entry?: TimeEntry;
  cancelHref?: string;
}

/** Zeit erfassen oder korrigieren. Dauer als «1:30», «1,5» oder «90m». */
export function TimeEntryForm({ slug, projects, today, defaultDate, defaultProjectId, entry, cancelHref }: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const options =
    entry && !projects.some((p) => p.id === entry.project.id)
      ? [{ id: entry.project.id, name: `${entry.project.number} · ${entry.project.name}` }, ...projects]
      : projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const minutes = parseDuration(data.duration ?? '');
    setErrors({});
    setMessage(null);
    if (minutes === null) {
      setErrors({ minutes: 'Dauer z. B. als 1:30, 1,5 oder 90m angeben' });
      return;
    }
    const body = { projectId: data.projectId, date: data.date, minutes, description: data.description };
    setSaving(true);
    try {
      if (entry) {
        await apiSend('PATCH', `/t/${slug}/time-entries/${entry.id}`, body);
        router.push(cancelHref ?? `/t/${slug}/zeiterfassung`);
      } else {
        await apiSend('POST', `/t/${slug}/time-entries`, body);
        setMessage({ tone: 'success', text: `${formatMinutes(minutes)} Stunden erfasst.` });
        const form = formRef.current;
        if (form) {
          (form.elements.namedItem('duration') as HTMLInputElement).value = '';
          (form.elements.namedItem('description') as HTMLInputElement).value = '';
        }
      }
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setMessage({ tone: 'danger', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  if (options.length === 0) {
    return <Alert tone="info">Es gibt kein geplantes oder aktives Projekt, auf das Zeit erfasst werden kann.</Alert>;
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-4">
      {message && (
        <div role="status">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-6">
        <Field label="Projekt" error={errors.projectId} required className="md:col-span-3">
          {(p) => (
            <Select {...p} name="projectId" defaultValue={entry?.project.id ?? defaultProjectId ?? options[0]!.id}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Datum" error={errors.date} required className="md:col-span-2">
          {(p) => <Input {...p} name="date" type="date" max={today} defaultValue={entry?.date ?? defaultDate} />}
        </Field>
        <Field label="Dauer" error={errors.minutes} required hint="z. B. 1:30" className="md:col-span-1">
          {(p) => (
            <Input
              {...p}
              name="duration"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={entry ? formatMinutes(entry.minutes) : ''}
              placeholder="h:mm"
            />
          )}
        </Field>
        <Field label="Tätigkeit" error={errors.description} required className="md:col-span-6">
          {(p) => <Input {...p} name="description" maxLength={1000} autoComplete="off" defaultValue={entry?.description ?? ''} />}
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {entry ? 'Änderung speichern' : 'Zeit erfassen'}
        </Button>
        {entry && cancelHref && (
          <Link href={cancelHref} className={buttonClass('secondary')}>
            Abbrechen
          </Link>
        )}
      </div>
    </form>
  );
}
