'use client';
import {
  MAINTENANCE_PRIORITY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type MaintenanceOrder,
  type MaintenancePriority,
  type MaintenanceType,
} from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  assets: Array<{ id: string; label: string; depth: number }>;
  people: Array<{ id: string; name: string }>;
  order?: MaintenanceOrder;
  defaultAssetId?: string;
  defaultDueDate: string;
}

const TYPES = Object.entries(MAINTENANCE_TYPE_LABELS) as Array<[MaintenanceType, string]>;
const PRIORITIES = Object.entries(MAINTENANCE_PRIORITY_LABELS) as Array<[MaintenancePriority, string]>;

/** Instandhaltungsauftrag erfassen und bearbeiten; der Status wird separat gewechselt. */
export function MaintenanceForm({ slug, assets, people, order, defaultAssetId, defaultDueDate }: Props) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = {
      title: data.title,
      type: data.type,
      priority: data.priority,
      assetId: data.assetId,
      assigneeId: data.assigneeId ?? '',
      dueDate: data.dueDate,
      description: data.description,
      ...(order ? {} : { status: data.status }),
    };
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (order) {
        await apiSend('PATCH', `/t/${slug}/maintenance-orders/${order.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<MaintenanceOrder>('POST', `/t/${slug}/maintenance-orders`, body);
        router.push(`/t/${slug}/instandhaltung/${created.id}`);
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

  // Bisherige Anlage und Person bleiben wählbar, auch wenn sie nicht in den Optionen stehen.
  const assetOptions =
    order && !assets.some((a) => a.id === order.asset.id)
      ? [{ id: order.asset.id, label: `${order.asset.number} · ${order.asset.name}`, depth: 0 }, ...assets]
      : assets;
  const peopleOptions =
    order?.assignee && !people.some((p) => p.id === order.assignee!.userId)
      ? [{ id: order.assignee.userId, name: order.assignee.displayName }, ...people]
      : people;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Titel" error={errors.title} required className="sm:col-span-2">
          {(p) => <Input {...p} name="title" defaultValue={order?.title} maxLength={160} autoComplete="off" />}
        </Field>
        <Field label="Anlage" error={errors.assetId} required className="sm:col-span-2">
          {(p) => (
            <Select {...p} name="assetId" defaultValue={order?.asset.id ?? defaultAssetId ?? ''}>
              <option value="" disabled>
                Anlage wählen
              </option>
              {assetOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {'  '.repeat(o.depth)}
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Art" error={errors.type} required>
          {(p) => (
            <Select {...p} name="type" defaultValue={order?.type ?? 'inspection'}>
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
            <Select {...p} name="priority" defaultValue={order?.priority ?? 'normal'}>
              {PRIORITIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Fällig am" error={errors.dueDate} required>
          {(p) => <Input {...p} name="dueDate" type="date" defaultValue={order?.dueDate ?? defaultDueDate} />}
        </Field>
        <Field label="Zuständig" error={errors.assigneeId} hint="Optional">
          {(p) => (
            <Select {...p} name="assigneeId" defaultValue={order?.assignee?.userId ?? ''}>
              <option value="">Niemand zugewiesen</option>
              {peopleOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {!order && (
          <Field label="Status" error={errors.status}>
            {(p) => (
              <Select {...p} name="status" defaultValue="open">
                <option value="open">Offen</option>
                <option value="planned">Geplant</option>
              </Select>
            )}
          </Field>
        )}
        <Field label="Beschreibung" error={errors.description} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="description" defaultValue={order?.description ?? ''} maxLength={4000} />}
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {order ? 'Speichern' : 'Auftrag erfassen'}
        </Button>
        {!order && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
