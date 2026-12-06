'use client';
import type { Role } from '@flowera/contracts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input } from '@flowera/ui';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

export interface PermissionGroup {
  moduleKey: string;
  moduleName: string;
  permissions: Array<{ key: string; label: string }>;
}

interface Props {
  slug: string;
  roles: Role[];
  catalog: PermissionGroup[];
  manage: boolean;
  ownPermissions: string[];
  ownRoleId: string;
}

export function RolesManager({ slug, roles, catalog, manage, ownPermissions, ownRoleId }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const labels = new Map(catalog.flatMap((g) => g.permissions.map((p) => [p.key, p.label] as const)));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { name: form.get('name'), description: form.get('description'), permissions: form.getAll('permissions') };
    setSaving(true);
    setErrors({});
    try {
      if (editing === 'new') await apiSend('POST', `/t/${slug}/roles`, body);
      else if (editing) await apiSend('PATCH', `/t/${slug}/roles/${editing.id}`, body);
      setFeedback({ tone: 'success', text: 'Rolle gespeichert.' });
      setEditing(null);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setFeedback({ tone: 'danger', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove(role: Role) {
    setFeedback(null);
    try {
      await apiSend('DELETE', `/t/${slug}/roles/${role.id}`);
      setFeedback({ tone: 'success', text: `Rolle «${role.name}» gelöscht.` });
      router.refresh();
    } catch (err) {
      setFeedback({ tone: 'danger', text: err instanceof ApiClientError ? err.message : 'Löschen fehlgeschlagen' });
    }
  }

  const current = editing && editing !== 'new' ? editing : null;

  return (
    <div className="space-y-4">
      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}
      {manage && !editing && (
        <Button
          onClick={() => {
            setEditing('new');
            setFeedback(null);
            setErrors({});
          }}
        >
          <Plus className="size-4" aria-hidden />
          Neue Rolle
        </Button>
      )}
      {editing && (
        <Card title={current ? `Rolle «${current.name}» bearbeiten` : 'Neue Rolle'}>
          <form onSubmit={onSubmit} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Name" error={errors.name} required>
                {(p) => <Input {...p} name="name" defaultValue={current?.name} maxLength={60} />}
              </Field>
              <Field label="Beschreibung" error={errors.description}>
                {(p) => <Input {...p} name="description" defaultValue={current?.description} maxLength={240} />}
              </Field>
            </div>
            <fieldset className="space-y-4">
              <legend className="text-sm font-medium text-ink">Berechtigungen</legend>
              {errors.permissions && <p className="text-xs font-medium text-danger">{errors.permissions}</p>}
              {catalog.map((group) => (
                <div key={group.moduleKey}>
                  <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{group.moduleName}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.permissions.map((p) => (
                      <Checkbox
                        key={p.key}
                        name="permissions"
                        value={p.key}
                        label={p.label}
                        description={ownPermissions.includes(p.key) ? undefined : 'Nicht vergebbar: Sie besitzen diese Berechtigung nicht'}
                        disabled={!ownPermissions.includes(p.key)}
                        defaultChecked={current?.permissions.includes(p.key)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
            <div className="flex gap-3">
              <Button type="submit" loading={saving}>
                Speichern
              </Button>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Abbrechen
              </Button>
            </div>
          </form>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((role) => (
          <Card
            key={role.id}
            title={role.name}
            actions={
              <span className="flex items-center gap-2">
                {role.isSystem ? <Badge>System</Badge> : <Badge tone="info">Eigene Rolle</Badge>}
                <Badge>
                  {role.memberCount} {role.memberCount === 1 ? 'Person' : 'Personen'}
                </Badge>
              </span>
            }
          >
            {role.description && <p className="mb-3 text-sm text-muted">{role.description}</p>}
            <ul className="flex flex-wrap gap-1.5">
              {role.permissions.includes('*') ? (
                <li>
                  <Badge tone="success">Alle Berechtigungen</Badge>
                </li>
              ) : role.permissions.length === 0 ? (
                <li className="text-sm text-muted">Keine Berechtigungen</li>
              ) : (
                role.permissions.map((p) => (
                  <li key={p}>
                    <Badge>{labels.get(p) ?? p}</Badge>
                  </li>
                ))
              )}
            </ul>
            {manage && !role.isSystem && role.id !== ownRoleId && (
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditing(role);
                    setFeedback(null);
                    setErrors({});
                  }}
                >
                  Bearbeiten
                </Button>
                {role.memberCount === 0 && (
                  <Button size="sm" variant="ghost" onClick={() => remove(role)}>
                    Löschen
                  </Button>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
