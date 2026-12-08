'use client';
import type { PlanGenerationResult } from '@flowera/contracts';
import { Alert, Button } from '@flowera/ui';
import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

/** Ohne `planId`: alle fälligen Pläne prüfen; mit `planId`: Auftrag dieses Plans sofort erzeugen. */
export function PlanGenerateButton({ slug, planId, label }: { slug: string; planId?: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'info' | 'danger'; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const path = planId ? `/t/${slug}/maintenance-plans/${planId}/generate` : `/t/${slug}/maintenance-plans/generate`;
      const result = await apiSend<PlanGenerationResult>('POST', path);
      const n = result.created.length;
      setMessage(
        n > 0
          ? { tone: 'success', text: n === 1 ? `Auftrag ${result.created[0]!.number} erzeugt.` : `${n} Aufträge erzeugt.` }
          : { tone: 'info', text: 'Keine fälligen Pläne. Es wurde kein Auftrag erzeugt.' },
      );
      router.refresh();
    } catch (err) {
      setMessage({ tone: 'danger', text: err instanceof ApiClientError ? err.message : 'Erzeugen fehlgeschlagen' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" size="sm" loading={busy} onClick={run}>
        <RefreshCw className="size-4" aria-hidden />
        {label}
      </Button>
      <div aria-live="polite">{message && <Alert tone={message.tone}>{message.text}</Alert>}</div>
    </div>
  );
}
