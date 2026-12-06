'use client';
import { Alert, Button } from '@flowera/ui';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

/** Löschen mit expliziter Bestätigung. */
export function DeleteButton({
  path,
  redirectTo,
  label,
  confirmText,
}: {
  path: string;
  redirectTo: string;
  label: string;
  confirmText: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!confirming) {
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        <Trash2 className="size-4" aria-hidden />
        {label}
      </Button>
    );
  }
  return (
    <div className="space-y-3" role="group" aria-label="Löschen bestätigen">
      <p className="text-sm text-ink">{confirmText}</p>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex gap-2">
        <Button
          variant="danger"
          loading={busy}
          autoFocus
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await apiSend('DELETE', path);
              router.push(redirectTo);
              router.refresh();
            } catch (err) {
              setError(err instanceof ApiClientError ? err.message : 'Löschen fehlgeschlagen');
              setBusy(false);
            }
          }}
        >
          Endgültig löschen
        </Button>
        <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
          Abbrechen
        </Button>
      </div>
    </div>
  );
}
