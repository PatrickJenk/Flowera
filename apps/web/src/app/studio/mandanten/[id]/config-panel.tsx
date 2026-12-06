'use client';
import {
  CONFIG_SOURCE_LABELS,
  type ConfigPreview,
  type ConfigState,
  LOGO_CONTENT_TYPES,
  LOGO_MAX_BYTES,
  type TenantConfig,
  type TenantModuleState,
  type UploadedAsset,
} from '@flowera/contracts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, useId, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';
import { formatDateTime } from '@/lib/format';

type Message = { tone: 'danger' | 'success'; text: string } | null;

function describeChange(change: ConfigPreview['changes'][number]): string {
  switch (change.field) {
    case 'name':
      return `Name: «${change.from}» → «${change.to}»`;
    case 'brandColor':
      return `Markenfarbe: ${change.from} → ${change.to}`;
    case 'logo':
      return change.to ? (change.from ? 'Logo ersetzt' : 'Logo hinzugefügt') : 'Logo entfernt';
    case 'module':
      return `${change.moduleName} ${change.to === 'enabled' ? 'aktivieren' : 'deaktivieren'}`;
  }
}

function PreviewBox({ preview }: { preview: ConfigPreview }) {
  return (
    <div className="space-y-3 rounded-md border border-border p-4" aria-live="polite">
      <h3 className="text-sm font-semibold text-ink">Vorschau gegenüber Version {preview.currentVersion}</h3>
      {preview.changes.length === 0 ? (
        <p className="text-sm text-muted">Keine Änderungen.</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          {preview.changes.map((c, i) => (
            <li key={i}>{describeChange(c)}</li>
          ))}
        </ul>
      )}
      {preview.problems.length > 0 && (
        <Alert tone="danger" title="Nicht veröffentlichbar">
          <ul className="list-disc pl-5">
            {preview.problems.map((p) => (
              <li key={`${p.module}-${p.reason}`}>{p.message}</li>
            ))}
          </ul>
        </Alert>
      )}
      {preview.changes.some((c) => c.field === 'module' && c.to === 'disabled') && (
        <p className="text-sm text-muted">Deaktivierte Module werden für alle Benutzer gesperrt. Die Daten bleiben erhalten.</p>
      )}
    </div>
  );
}

/**
 * Konfiguration bearbeiten (Entwurf im Browser), Vorschau prüfen und als neue Version veröffentlichen.
 * Die erwartete Version verhindert das Überschreiben gleichzeitiger Änderungen.
 */
export function ConfigPanel({ tenantId, state, modules }: { tenantId: string; state: ConfigState; modules: TenantModuleState[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<TenantConfig>(state.current);
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<ConfigPreview | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<{ version: number; preview: ConfigPreview } | null>(null);
  const logoInputId = useId();
  const selectable = modules.filter((m) => m.key !== 'core');

  const update = (patch: Partial<TenantConfig>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setPreview(null);
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage({ tone: 'danger', text: err instanceof ApiClientError ? err.message : 'Aktion fehlgeschlagen' });
    } finally {
      setBusy(false);
    }
  }

  async function onLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!(LOGO_CONTENT_TYPES as readonly string[]).includes(file.type) || file.size > LOGO_MAX_BYTES) {
      setMessage({ tone: 'danger', text: `Nur PNG, JPEG oder WebP bis ${LOGO_MAX_BYTES / 1024} KB.` });
      return;
    }
    await run(async () => {
      const res = await fetch(`/api/v1/studio/tenants/${tenantId}/logo`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': file.type },
        body: file,
      });
      const body = (await res.json()) as UploadedAsset & { message?: string };
      if (!res.ok) throw new ApiClientError(res.status, { code: 'LOGO', message: body.message ?? 'Upload fehlgeschlagen' });
      update({ logoAssetId: body.id });
      setMessage({ tone: 'success', text: 'Logo hochgeladen. Es wird mit dem Veröffentlichen wirksam.' });
    });
  }

  return (
    <Card title="Konfiguration" className="lg:col-span-2">
      <p className="mb-4 text-sm text-muted">
        Aktuelle Version: <strong className="text-ink">{state.currentVersion}</strong>. Änderungen werden erst nach Vorschau und
        Veröffentlichen wirksam und als neue Version gespeichert.
      </p>
      {message && (
        <div className="mb-4" role="status">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () =>
              setPreview(await apiSend<ConfigPreview>('POST', `/studio/tenants/${tenantId}/config/preview`, { config: draft })),
            );
          }}
        >
          <Field label="Name" required>
            {(p) => <Input {...p} value={draft.name} onChange={(e) => update({ name: e.target.value })} maxLength={120} />}
          </Field>
          <Field label="Markenfarbe (Konfiguration)" hint="Format #RRGGBB, Kontrast zu Weiss mindestens 4.5:1">
            {(p) => <Input {...p} value={draft.brandColor} onChange={(e) => update({ brandColor: e.target.value })} maxLength={7} />}
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Module</legend>
            <div className="space-y-2">
              {selectable.map((m) => (
                <Checkbox
                  key={m.key}
                  label={`${m.name}${m.status === 'planned' ? ' (geplant)' : ''}`}
                  checked={draft.modules.includes(m.key)}
                  disabled={m.status === 'planned' && !draft.modules.includes(m.key)}
                  onChange={(e) =>
                    update({ modules: e.target.checked ? [...draft.modules, m.key].sort() : draft.modules.filter((k) => k !== m.key) })
                  }
                />
              ))}
            </div>
          </fieldset>
          <div>
            <p className="mb-2 text-sm font-medium text-ink">Logo</p>
            <div className="flex flex-wrap items-center gap-3">
              {draft.logoAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element -- geschützte API-Ressource, keine Optimierung nötig
                <img
                  src={`/api/v1/studio/tenants/${tenantId}/assets/${draft.logoAssetId}`}
                  alt="Logo (Entwurf)"
                  className="h-10 max-w-40 rounded border border-border bg-white object-contain p-1"
                />
              ) : (
                <span className="text-sm text-muted">Kein Logo</span>
              )}
              <label htmlFor={logoInputId} className="cursor-pointer text-sm font-medium text-primary underline-offset-2 hover:underline">
                Logo hochladen
              </label>
              <input id={logoInputId} type="file" accept={LOGO_CONTENT_TYPES.join(',')} className="sr-only" onChange={onLogo} />
              {draft.logoAssetId && (
                <Button size="sm" variant="ghost" onClick={() => update({ logoAssetId: null })}>
                  Logo entfernen
                </Button>
              )}
            </div>
          </div>
          <Field label="Notiz zur Version" hint="Optional, z. B. Grund der Änderung">
            {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" loading={busy && !preview}>
              Vorschau
            </Button>
            <Button
              disabled={!preview?.publishable}
              loading={busy && Boolean(preview)}
              onClick={() =>
                run(async () => {
                  const { version } = await apiSend<{ version: number }>('POST', `/studio/tenants/${tenantId}/config`, {
                    config: draft,
                    expectedVersion: state.currentVersion,
                    note,
                  });
                  setPreview(null);
                  setNote('');
                  setMessage({ tone: 'success', text: `Version ${version} veröffentlicht.` });
                  router.refresh();
                })
              }
            >
              Veröffentlichen
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(state.current);
                setPreview(null);
              }}
            >
              Entwurf verwerfen
            </Button>
          </div>
          {preview && <PreviewBox preview={preview} />}
        </form>

        <section aria-labelledby={`${logoInputId}-history`}>
          <h3 id={`${logoInputId}-history`} className="mb-2 text-sm font-semibold text-ink">
            Versionen
          </h3>
          <ol className="divide-y divide-border rounded-md border border-border">
            {state.versions.map((v) => (
              <li key={v.version} className="space-y-2 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink">
                    Version {v.version}{' '}
                    <Badge tone={v.version === state.currentVersion ? 'success' : 'neutral'}>{CONFIG_SOURCE_LABELS[v.source]}</Badge>
                  </span>
                  <time className="text-xs text-muted" dateTime={v.createdAt}>
                    {formatDateTime(v.createdAt)}
                    {v.createdBy ? ` · ${v.createdBy}` : ''}
                  </time>
                </div>
                {v.note && <p className="text-muted">{v.note}</p>}
                {v.version !== state.currentVersion && (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Rücksetzen auf Version ${v.version} prüfen`}
                    onClick={() =>
                      run(async () =>
                        setRestore({
                          version: v.version,
                          preview: await apiSend<ConfigPreview>('GET', `/studio/tenants/${tenantId}/config/versions/${v.version}/preview`),
                        }),
                      )
                    }
                  >
                    Rücksetzen prüfen
                  </Button>
                )}
                {restore?.version === v.version && (
                  <div className="space-y-2">
                    <PreviewBox preview={restore.preview} />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!restore.preview.publishable}
                        loading={busy}
                        onClick={() =>
                          run(async () => {
                            const { version } = await apiSend<{ version: number }>(
                              'POST',
                              `/studio/tenants/${tenantId}/config/versions/${v.version}/restore`,
                              { expectedVersion: state.currentVersion },
                            );
                            setRestore(null);
                            setMessage({ tone: 'success', text: `Auf Version ${v.version} zurückgesetzt (neue Version ${version}).` });
                            router.refresh();
                          })
                        }
                      >
                        Auf Version {v.version} zurücksetzen
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRestore(null)}>
                        Abbrechen
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Card>
  );
}
