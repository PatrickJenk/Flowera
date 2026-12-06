'use client';
import type { IndustryTemplate, ModuleManifest } from '@flowera/module-registry';
import { Alert, Badge, Button, Field, Input } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export function NewTenantForm({ templates, modules }: { templates: IndustryTemplate[]; modules: ModuleManifest[] }) {
  const router = useRouter();
  const [template, setTemplate] = useState(templates[0]?.key ?? '');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [color, setColor] = useState('#0F766E');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const byKey = new Map(modules.map((m) => [m.key, m]));
  const selected = templates.find((t) => t.key === template);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setErrors({});
    setError(null);
    try {
      const created = await apiSend<{ id: string }>('POST', '/studio/tenants', {
        name: form.get('name'),
        slug,
        templateKey: template,
        brandColor: color,
        admin: { email: form.get('adminEmail'), displayName: form.get('adminName') },
      });
      router.push(`/studio/mandanten/${created.id}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setError(err.message);
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Unternehmensname" error={errors.name} required>
          {(p) => (
            <Input
              {...p}
              name="name"
              maxLength={120}
              onChange={(e) => {
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          )}
        </Field>
        <Field label="Kurzname (URL)" error={errors.slug} hint="Kleinbuchstaben, Ziffern und Bindestriche" required>
          {(p) => (
            <Input
              {...p}
              name="slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="font-mono"
            />
          )}
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Branchenvorlage *</legend>
        {errors.templateKey && <p className="mb-2 text-xs font-medium text-danger">{errors.templateKey}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          {templates.map((t) => (
            <label
              key={t.key}
              className="flex cursor-pointer flex-col gap-1 rounded-md border border-border-strong p-3 text-sm has-checked:border-primary has-checked:ring-1 has-checked:ring-primary"
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="template"
                  value={t.key}
                  checked={template === t.key}
                  onChange={() => setTemplate(t.key)}
                  className="accent-[var(--color-primary)]"
                />
                {t.name}
              </span>
              <span className="text-xs text-muted">Version {t.version}</span>
            </label>
          ))}
        </div>
        {selected && (
          <div className="mt-3 rounded-md bg-surface-muted p-3 text-sm">
            <p className="mb-2 font-medium">Module dieser Vorlage</p>
            <ul className="flex flex-wrap gap-2">
              {selected.modules.map((key) => {
                const m = byKey.get(key);
                return (
                  <li key={key}>
                    <Badge tone={m?.status === 'available' ? 'success' : 'neutral'}>
                      {m?.name ?? key}
                      {m?.status === 'planned' ? ' (geplant)' : ''}
                    </Badge>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-muted">Geplante Module werden aktiviert, sobald sie verfügbar sind.</p>
          </div>
        )}
      </fieldset>

      <Field
        label="Markenfarbe"
        error={errors.brandColor}
        hint="Wird für Schaltflächen verwendet; Kontrast zu weisser Schrift mindestens 4.5:1."
      >
        {(p) => (
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label="Farbwähler"
              value={color}
              onChange={(e) => setColor(e.target.value.toUpperCase())}
              className="h-10 w-12 cursor-pointer rounded border border-border-strong"
            />
            <Input {...p} name="brandColor" value={color} onChange={(e) => setColor(e.target.value)} className="w-32 font-mono" />
          </div>
        )}
      </Field>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium text-ink sm:col-span-2">Erste Administratorin oder erster Administrator</legend>
        <Field label="Name" error={errors['admin.displayName']} required>
          {(p) => <Input {...p} name="adminName" maxLength={120} autoComplete="off" />}
        </Field>
        <Field label="E-Mail" error={errors['admin.email']} hint="Muss beim Identitätsanbieter bestätigt sein" required>
          {(p) => <Input {...p} name="adminEmail" type="email" autoComplete="off" />}
        </Field>
      </fieldset>

      <Button type="submit" loading={saving}>
        Mandant erstellen
      </Button>
    </form>
  );
}
