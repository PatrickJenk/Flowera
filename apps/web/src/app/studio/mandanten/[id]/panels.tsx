'use client';
import type { Member, Role, TenantModuleState, TenantStatus } from '@flowera/contracts';
import { Alert, Badge, Button, Card, Field, Input, Select, Table, Td, Th } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

type Feedback = { tone: 'success' | 'danger'; text: string } | null;

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function run(key: string, action: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(key);
    setFeedback(null);
    setErrors({});
    try {
      await action();
      setFeedback({ tone: 'success', text: success });
      router.refresh();
      return true;
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setFeedback({ tone: 'danger', text: err.message });
      }
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, feedback, errors, run };
}

export function SettingsPanel({ tenant }: { tenant: { id: string; name: string; brandColor: string; status: TenantStatus } }) {
  const { busy, feedback, errors, run } = useAction();
  const [color, setColor] = useState(tenant.brandColor);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(
      'settings',
      () => apiSend('PATCH', `/studio/tenants/${tenant.id}`, { name: form.get('name'), brandColor: color }),
      'Einstellungen gespeichert.',
    );
  }

  return (
    <Card title="Stammdaten und Branding">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}
        <Field label="Unternehmensname" error={errors.name} required>
          {(p) => <Input {...p} name="name" defaultValue={tenant.name} maxLength={120} />}
        </Field>
        <Field label="Markenfarbe" error={errors.brandColor} hint="Kontrast zu weisser Schrift mindestens 4.5:1">
          {(p) => (
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Farbwähler"
                value={color}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                className="h-10 w-12 cursor-pointer rounded border border-border-strong"
              />
              <Input {...p} value={color} onChange={(e) => setColor(e.target.value)} className="w-32 font-mono" />
              <span className="rounded-md px-3 py-2 text-sm font-medium text-white" style={{ background: color }}>
                Vorschau
              </span>
            </div>
          )}
        </Field>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={busy === 'settings'}>
            Speichern
          </Button>
          <Button
            variant={tenant.status === 'active' ? 'secondary' : 'primary'}
            loading={busy === 'status'}
            onClick={() =>
              run(
                'status',
                () => apiSend('PATCH', `/studio/tenants/${tenant.id}`, { status: tenant.status === 'active' ? 'suspended' : 'active' }),
                tenant.status === 'active' ? 'Mandant gesperrt. Benutzer haben keinen Zugriff mehr.' : 'Mandant entsperrt.',
              )
            }
          >
            {tenant.status === 'active' ? 'Mandant sperren' : 'Mandant entsperren'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ModulesPanel({ tenantId, modules }: { tenantId: string; modules: TenantModuleState[] }) {
  const { busy, feedback, run } = useAction();
  const [confirm, setConfirm] = useState<string | null>(null);
  const names = new Map(modules.map((m) => [m.key, m.name]));

  return (
    <Card title="Module">
      <div className="space-y-3">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}
        <ul className="divide-y divide-border">
          {modules.map((m) => {
            const core = m.category === 'core';
            return (
              <li key={m.key} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {m.name} <span className="font-mono text-xs text-muted">v{m.version}</span>
                    </p>
                    <p className="text-xs text-muted">{m.description}</p>
                    {m.dependencies.length > 0 && (
                      <p className="mt-1 text-xs text-muted">Benötigt: {m.dependencies.map((d) => names.get(d) ?? d).join(', ')}</p>
                    )}
                  </div>
                  <div className="shrink-0">
                    {core ? (
                      <Badge tone="info">Immer aktiv</Badge>
                    ) : m.status === 'planned' ? (
                      <Badge>Geplant</Badge>
                    ) : m.enabled ? (
                      <Button size="sm" variant="secondary" onClick={() => setConfirm(m.key)} disabled={busy !== null}>
                        Deaktivieren
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        loading={busy === m.key}
                        onClick={() =>
                          run(
                            m.key,
                            () => apiSend('PUT', `/studio/tenants/${tenantId}/modules/${m.key}`, { enabled: true }),
                            `${m.name} aktiviert.`,
                          )
                        }
                      >
                        Aktivieren
                      </Button>
                    )}
                  </div>
                </div>
                {confirm === m.key && (
                  <div
                    className="mt-3 rounded-md border border-yellow-200 bg-warning-surface p-3 text-sm"
                    role="group"
                    aria-label="Deaktivierung bestätigen"
                  >
                    <p>
                      <strong>{m.name}</strong> wird für alle Benutzer gesperrt (Oberfläche und API). Die Daten bleiben erhalten und sind
                      nach erneuter Aktivierung wieder verfügbar.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        autoFocus
                        loading={busy === m.key}
                        onClick={async () => {
                          await run(
                            m.key,
                            () => apiSend('PUT', `/studio/tenants/${tenantId}/modules/${m.key}`, { enabled: false }),
                            `${m.name} deaktiviert.`,
                          );
                          setConfirm(null);
                        }}
                      >
                        Deaktivieren
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setConfirm(null)}>
                        Abbrechen
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

export function MembersPanel({ tenantId, members, roles }: { tenantId: string; members: Member[]; roles: Role[] }) {
  const { busy, feedback, errors, run } = useAction();
  const defaultRole = roles.find((r) => r.key === 'member')?.id ?? roles[0]?.id ?? '';

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const ok = await run(
      'add',
      () =>
        apiSend('POST', `/studio/tenants/${tenantId}/members`, {
          email: form.get('email'),
          displayName: form.get('displayName'),
          roleId: form.get('roleId'),
        }),
      'Benutzer hinzugefügt. Die Anmeldung erfolgt über den Identitätsanbieter.',
    );
    if (ok) formElement.reset();
  }

  return (
    <Card title="Benutzer">
      <div className="space-y-5">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}
        <Table caption="Benutzer des Mandanten">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Rolle</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Aktionen</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <Td>
                  <span className="block font-medium">{m.displayName}</span>
                  <span className="block text-xs text-muted">{m.email}</span>
                </Td>
                <Td>{m.roleName}</Td>
                <Td>{m.status === 'active' ? <Badge tone="success">Aktiv</Badge> : <Badge>Deaktiviert</Badge>}</Td>
                <Td className="text-right">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === m.id}
                    onClick={() =>
                      run(
                        m.id,
                        () =>
                          apiSend('PATCH', `/studio/tenants/${tenantId}/members/${m.id}`, {
                            status: m.status === 'active' ? 'disabled' : 'active',
                          }),
                        `${m.displayName} ${m.status === 'active' ? 'deaktiviert' : 'aktiviert'}.`,
                      )
                    }
                  >
                    {m.status === 'active' ? 'Deaktivieren' : 'Aktivieren'}
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <form
          onSubmit={onSubmit}
          noValidate
          className="grid gap-4 rounded-md bg-surface-muted p-4 sm:grid-cols-[1fr_1fr_12rem_auto] sm:items-end"
        >
          <Field label="Name" error={errors.displayName} required>
            {(p) => <Input {...p} name="displayName" maxLength={120} autoComplete="off" />}
          </Field>
          <Field label="E-Mail" error={errors.email} required>
            {(p) => <Input {...p} name="email" type="email" autoComplete="off" />}
          </Field>
          <Field label="Rolle" error={errors.roleId}>
            {(p) => (
              <Select {...p} name="roleId" defaultValue={defaultRole}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" loading={busy === 'add'}>
            Hinzufügen
          </Button>
        </form>
      </div>
    </Card>
  );
}
