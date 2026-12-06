'use client';
import { MAINTENANCE_FINAL_STATUS, MAINTENANCE_TRANSITIONS, type MaintenanceStatus } from '@flowera/contracts';
import { Alert, Button, Field, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

const ACTION_LABELS: Record<MaintenanceStatus, string> = {
  open: 'Zurück auf offen',
  planned: 'Einplanen',
  in_progress: 'Arbeit beginnen',
  completed: 'Abschliessen',
  cancelled: 'Abbrechen',
};

/** Statuswechsel nach dem erlaubten Ablauf; Abschluss und Abbruch verlangen eine Bemerkung. */
export function MaintenanceStatusActions({ slug, id, status }: { slug: string; id: string; status: MaintenanceStatus }) {
  const router = useRouter();
  const [pending, setPending] = useState<MaintenanceStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const targets = MAINTENANCE_TRANSITIONS[status];
  if (targets.length === 0) return <p className="text-sm text-muted">Dieser Auftrag ist erledigt und kann nicht mehr geändert werden.</p>;

  async function change(to: MaintenanceStatus, note?: string) {
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      await apiSend('POST', `/t/${slug}/maintenance-orders/${id}/status`, { status: to, note });
      setPending(null);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldError(err.fields.note);
      } else setError('Aktion fehlgeschlagen');
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void change(pending, String(new FormData(event.currentTarget).get('note') ?? ''));
        }}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label={pending === 'completed' ? 'Ergebnis' : 'Begründung'} error={fieldError} required>
          {(p) => <Textarea {...p} name="note" maxLength={4000} autoFocus />}
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy} variant={pending === 'cancelled' ? 'danger' : 'primary'}>
            {pending === 'completed' ? 'Auftrag abschliessen' : 'Auftrag abbrechen'}
          </Button>
          <Button variant="ghost" onClick={() => setPending(null)}>
            Zurück
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {targets.map((to) => (
          <Button
            key={to}
            size="sm"
            variant={to === 'cancelled' ? 'ghost' : to === 'open' || to === 'planned' ? 'secondary' : 'primary'}
            loading={busy && !MAINTENANCE_FINAL_STATUS.includes(to)}
            onClick={() => (MAINTENANCE_FINAL_STATUS.includes(to) ? setPending(to) : void change(to))}
          >
            {ACTION_LABELS[to]}
          </Button>
        ))}
      </div>
    </div>
  );
}
