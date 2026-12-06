'use client';
import { Alert, Button, Input, buttonClass } from '@flowera/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(method: 'POST' | 'DELETE', path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      await apiSend(method, path, body);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Aktion fehlgeschlagen');
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

/** Aktionen für eigene Einträge (Entwurf oder zurückgewiesen). */
export function OwnEntryActions({ slug, id, editHref, label }: { slug: string; id: string; editHref: string; label: string }) {
  const { busy, error, run } = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const path = `/t/${slug}/time-entries/${id}`;
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {confirmDelete ? (
          <>
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              onClick={() => run('DELETE', path)}
              aria-label={`Löschen bestätigen: ${label}`}
            >
              Löschen bestätigen
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" loading={busy} onClick={() => run('POST', `${path}/submit`)} aria-label={`Einreichen: ${label}`}>
              Einreichen
            </Button>
            <Link href={editHref} className={buttonClass('secondary', 'sm')} aria-label={`Bearbeiten: ${label}`}>
              Bearbeiten
            </Link>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} aria-label={`Löschen: ${label}`}>
              Löschen
            </Button>
          </>
        )}
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}

/** Freigeben oder mit Begründung zurückweisen (Vier Augen Prinzip, serverseitig geprüft). */
export function ReviewActions({ slug, id, label }: { slug: string; id: string; label: string }) {
  const { busy, error, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const reasonId = useId();
  const path = `/t/${slug}/time-entries/${id}`;
  return (
    <div className="flex flex-col items-end gap-2">
      {rejecting ? (
        <form
          className="flex flex-wrap items-end justify-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run('POST', `${path}/reject`, { reason });
          }}
        >
          <div>
            <label htmlFor={reasonId} className="mb-1 block text-xs font-medium">
              Grund
            </label>
            <Input id={reasonId} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus />
          </div>
          <Button size="sm" variant="danger" type="submit" loading={busy}>
            Zurückweisen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
            Abbrechen
          </Button>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button size="sm" loading={busy} onClick={() => run('POST', `${path}/approve`)} aria-label={`Freigeben: ${label}`}>
            Freigeben
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setRejecting(true)} aria-label={`Zurückweisen: ${label}`}>
            Zurückweisen
          </Button>
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}
