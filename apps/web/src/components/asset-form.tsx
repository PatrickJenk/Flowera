'use client';
import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS, type Asset, type AssetStatus, type AssetType } from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  parents: Array<{ id: string; label: string; depth: number }>;
  asset?: Asset;
  /** Vorbelegung beim Erfassen direkt unter einer Anlage. */
  defaultParentId?: string;
}

const TYPES = Object.entries(ASSET_TYPE_LABELS) as Array<[AssetType, string]>;
const STATUSES = Object.entries(ASSET_STATUS_LABELS) as Array<[AssetStatus, string]>;
const coordinate = (value: number | null | undefined) => (value == null ? '' : String(value));

/** Anlage erfassen und bearbeiten; Validierung serverseitig mit gemeinsamen Contracts. */
export function AssetForm({ slug, parents, asset, defaultParentId }: Props) {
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
      type: data.type,
      status: data.status,
      parentId: data.parentId || null,
      street: data.street,
      postalCode: data.postalCode,
      city: data.city,
      latitude: data.latitude ?? '',
      longitude: data.longitude ?? '',
      commissionedOn: data.commissionedOn ?? '',
      manufacturer: data.manufacturer,
      model: data.model,
      serialNumber: data.serialNumber,
      notes: data.notes,
    };
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (asset) {
        await apiSend('PATCH', `/t/${slug}/assets/${asset.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<Asset>('POST', `/t/${slug}/assets`, body);
        router.push(`/t/${slug}/anlagen/${created.id}`);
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
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-ink">Stammdaten</legend>
        <Field label="Anlagennummer" error={errors.number} required hint="Eindeutig, z. B. TS-103">
          {(p) => <Input {...p} name="number" defaultValue={asset?.number} maxLength={40} autoComplete="off" />}
        </Field>
        <Field label="Typ" error={errors.type} required>
          {(p) => (
            <Select {...p} name="type" defaultValue={asset?.type ?? 'transformer_station'}>
              {TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Bezeichnung" error={errors.name} required className="sm:col-span-2">
          {(p) => <Input {...p} name="name" defaultValue={asset?.name} maxLength={160} autoComplete="off" />}
        </Field>
        <Field label="Übergeordnete Anlage" error={errors.parentId} hint="Leer = oberste Ebene">
          {(p) => (
            <Select {...p} name="parentId" defaultValue={asset ? (asset.parent?.id ?? '') : (defaultParentId ?? '')}>
              <option value="">Keine (oberste Ebene)</option>
              {parents.map((o) => (
                <option key={o.id} value={o.id}>
                  {'  '.repeat(o.depth)}
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status" error={errors.status}>
          {(p) => (
            <Select {...p} name="status" defaultValue={asset?.status ?? 'in_operation'}>
              {STATUSES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-ink">Standort</legend>
        <Field label="Strasse" error={errors.street} className="sm:col-span-2">
          {(p) => <Input {...p} name="street" defaultValue={asset?.street ?? ''} maxLength={160} autoComplete="off" />}
        </Field>
        <Field label="PLZ" error={errors.postalCode}>
          {(p) => <Input {...p} name="postalCode" defaultValue={asset?.postalCode ?? ''} maxLength={12} autoComplete="off" />}
        </Field>
        <Field label="Ort" error={errors.city}>
          {(p) => <Input {...p} name="city" defaultValue={asset?.city ?? ''} maxLength={80} autoComplete="off" />}
        </Field>
        <Field label="Breite (WGS84)" error={errors.latitude} hint="Dezimalgrad, z. B. 46.948">
          {(p) => <Input {...p} name="latitude" inputMode="decimal" defaultValue={coordinate(asset?.latitude)} autoComplete="off" />}
        </Field>
        <Field label="Länge (WGS84)" error={errors.longitude} hint="Dezimalgrad, z. B. 7.447">
          {(p) => <Input {...p} name="longitude" inputMode="decimal" defaultValue={coordinate(asset?.longitude)} autoComplete="off" />}
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-ink">Technische Angaben</legend>
        <Field label="Hersteller" error={errors.manufacturer}>
          {(p) => <Input {...p} name="manufacturer" defaultValue={asset?.manufacturer ?? ''} maxLength={120} autoComplete="off" />}
        </Field>
        <Field label="Modell" error={errors.model}>
          {(p) => <Input {...p} name="model" defaultValue={asset?.model ?? ''} maxLength={120} autoComplete="off" />}
        </Field>
        <Field label="Seriennummer" error={errors.serialNumber}>
          {(p) => <Input {...p} name="serialNumber" defaultValue={asset?.serialNumber ?? ''} maxLength={80} autoComplete="off" />}
        </Field>
        <Field label="Inbetriebnahme" error={errors.commissionedOn}>
          {(p) => <Input {...p} name="commissionedOn" type="date" defaultValue={asset?.commissionedOn ?? ''} />}
        </Field>
        <Field label="Bemerkungen" error={errors.notes} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="notes" defaultValue={asset?.notes ?? ''} maxLength={4000} />}
        </Field>
      </fieldset>

      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {asset ? 'Speichern' : 'Anlage erfassen'}
        </Button>
        {!asset && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
