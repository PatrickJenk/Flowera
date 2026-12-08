'use client';
import {
  INTERVAL_UNIT_LABELS,
  type IntervalUnit,
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type MaintenancePlan,
  type MaintenancePriority,
  type MaintenanceType,
} from '@flowera/contracts';
import { Alert, Button, Checkbox, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  assets: Array<{ id: string; label: string; depth: number }>;
  people: Array<{ id: string; name: string }>;
  plan?: MaintenancePlan;
  defaultAssetId?: string;
  defaultStartDate: string;
}

const TYPES = Object.entries(MAINTENANCE_TYPE_LABELS) as Array<[MaintenanceType, string]>;
const PRIORITIES = Object.entries(MAINTENANCE_PRIORITY_LABELS) as Array<[MaintenancePriority, string]>;
const UNITS = Object.entries(INTERVAL_UNIT_LABELS) as Array<[IntervalUnit, string]>;

/** Wartungsplan erfassen und bearbeiten. */
export function MaintenancePlanForm({ slug, assets, people, plan, defaultAssetId, defaultStartDate }: Props) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form) as Record<string, string>;
    const body = {
      title: data.title,
      type: data.type,
      priority: data.priority,
      assetId: data.assetId,
      assigneeId: data.assigneeId ?? '',
      intervalValue: data.intervalValue,
      intervalUnit: data.intervalUnit,
      startDate: data.startDate,
      leadDays: data.leadDays,
      description: data.description,
      ...(plan ? { active: form.get('active') === 'on' } : {}),
    };
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (plan) {
        await apiSend('PATCH', `/t/${slug}/maintenance-plans/${plan.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<MaintenancePlan>('POST', `/t/${slug}/maintenance-plans`, body);
        router.push(`/t/${slug}/instandhaltung/plaene/${created.id}`);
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

  const assetOptions =
    plan && !assets.some((a) => a.id === plan.asset.id)
      ? [{ id: plan.asset.id, label: `${plan.asset.number} · ${plan.asset.name}`, depth: 0 }, ...assets]
      : assets;
  const peopleOptions =
    plan?.assignee && !people.some((p) => p.id === plan.assignee!.userId)
      ? [{ id: plan.assignee.userId, name: plan.assignee.displayName }, ...people]
      : people;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Titel" error={errors.title} required className="sm:col-span-2" hint="Wird als Titel der erzeugten Aufträge verwendet">
          {(p) => <Input {...p} name="title" defaultValue={plan?.title} maxLength={160} autoComplete="off" />}
        </Field>
        <Field label="Anlage" error={errors.assetId} required className="sm:col-span-2">
          {(p) => (
            <Select {...p} name="assetId" defaultValue={plan?.asset.id ?? defaultAssetId ?? ''}>
              <option value="" disabled>
                Anlage wählen
              </option>
              {assetOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {'  '.repeat(o.depth)}
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Alle" error={errors.intervalValue} required>
          {(p) => (
            <Input
              {...p}
              name="intervalValue"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              defaultValue={plan?.intervalValue ?? 12}
            />
          )}
        </Field>
        <Field label="Einheit" error={errors.intervalUnit} required>
          {(p) => (
            <Select {...p} name="intervalUnit" defaultValue={plan?.intervalUnit ?? 'month'}>
              {UNITS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Erste Fälligkeit" error={errors.startDate} required hint="Weitere Termine werden ab diesem Datum berechnet">
          {(p) => <Input {...p} name="startDate" type="date" defaultValue={plan?.startDate ?? defaultStartDate} />}
        </Field>
        <Field label="Vorlauf in Tagen" error={errors.leadDays} hint="So viele Tage vor der Fälligkeit entsteht der Auftrag">
          {(p) => <Input {...p} name="leadDays" type="number" inputMode="numeric" min={0} max={365} defaultValue={plan?.leadDays ?? 14} />}
        </Field>
        <Field label="Art" error={errors.type} required>
          {(p) => (
            <Select {...p} name="type" defaultValue={plan?.type ?? 'inspection'}>
              {TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priorität" error={errors.priority}>
          {(p) => (
            <Select {...p} name="priority" defaultValue={plan?.priority ?? 'normal'}>
              {PRIORITIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Zuständig" error={errors.assigneeId} hint="Optional, wird in die Aufträge übernommen">
          {(p) => (
            <Select {...p} name="assigneeId" defaultValue={plan?.assignee?.userId ?? ''}>
              <option value="">Niemand zugewiesen</option>
              {peopleOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Beschreibung" error={errors.description} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="description" defaultValue={plan?.description ?? ''} maxLength={4000} />}
        </Field>
        {plan && (
          <div className="sm:col-span-2">
            <Checkbox
              name="active"
              label="Plan aktiv"
              description="Pausierte Pläne erzeugen keine Aufträge."
              defaultChecked={plan.active}
            />
          </div>
        )}
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {plan ? 'Speichern' : 'Plan erfassen'}
        </Button>
        {!plan && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
