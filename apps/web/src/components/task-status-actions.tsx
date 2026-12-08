'use client';
import { TASK_STATUS_LABELS, type TaskStatus } from '@flowera/contracts';
import { Alert, Button } from '@flowera/ui';
import { Check, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

const NEXT: Record<TaskStatus, Array<{ to: TaskStatus; label: string }>> = {
  open: [
    { to: 'done', label: 'Erledigt' },
    { to: 'in_progress', label: 'In Arbeit' },
  ],
  in_progress: [
    { to: 'done', label: 'Erledigt' },
    { to: 'open', label: 'Zurück auf offen' },
  ],
  done: [{ to: 'open', label: 'Wieder öffnen' }],
};

/**
 * Statuswechsel einer Aufgabe. `compact` zeigt nur die Hauptaktion (Liste),
 * sonst alle möglichen Wechsel (Detailseite).
 */
export function TaskStatusActions({
  slug,
  id,
  title,
  status,
  compact = false,
}: {
  slug: string;
  id: string;
  title: string;
  status: TaskStatus;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<TaskStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = compact ? NEXT[status].slice(0, 1) : NEXT[status];

  async function change(to: TaskStatus) {
    setBusy(to);
    setError(null);
    try {
      await apiSend('PATCH', `/t/${slug}/tasks/${id}`, { status: to });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status konnte nicht geändert werden');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {actions.map((a, index) => (
          <Button
            key={a.to}
            size="sm"
            variant={index === 0 && !compact ? 'primary' : 'secondary'}
            loading={busy === a.to}
            disabled={busy !== null}
            onClick={() => change(a.to)}
            aria-label={compact ? `${title}: ${a.label}` : undefined}
          >
            {a.to === 'done' ? (
              <Check className="size-4" aria-hidden />
            ) : a.to === 'open' && status === 'done' ? (
              <RotateCcw className="size-4" aria-hidden />
            ) : null}
            {a.label}
          </Button>
        ))}
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <span className="sr-only" aria-live="polite">
        Status: {TASK_STATUS_LABELS[status]}
      </span>
    </div>
  );
}
