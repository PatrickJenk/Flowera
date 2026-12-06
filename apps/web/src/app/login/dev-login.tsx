'use client';
import type { AuthOptions } from '@flowera/contracts';
import { Alert, cx } from '@flowera/ui';
import { FlaskConical } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

type DevUser = NonNullable<AuthOptions['devLogin']>['users'][number];

/** Lokaler Testmodus: nur sichtbar, wenn die API ihn explizit anbietet. */
export function DevLogin({ users }: { users: DevUser[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function login(email: string) {
    setPending(email);
    setError(null);
    try {
      await apiSend('POST', '/auth/dev-login', { email });
      router.replace('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Anmeldung fehlgeschlagen');
      setPending(null);
    }
  }

  return (
    <div className="space-y-3">
      <Alert tone="warning" title="Lokaler Testmodus">
        Anmeldung ohne Passwort, nur für die lokale Entwicklung mit synthetischen Demodaten.
      </Alert>
      {error && <Alert tone="danger">{error}</Alert>}
      <ul className="divide-y divide-border rounded-md border border-border" aria-label="Demo-Benutzer">
        {users.map((user) => (
          <li key={user.email}>
            <button
              type="button"
              onClick={() => login(user.email)}
              disabled={pending !== null}
              aria-busy={pending === user.email || undefined}
              className={cx('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-muted disabled:opacity-60')}
            >
              <FlaskConical className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{user.displayName}</span>
                <span className="block truncate text-xs text-muted">{user.email}</span>
                <span className="block text-xs text-muted">{user.hint}</span>
              </span>
              {pending === user.email && <span className="ml-auto text-xs text-muted">Anmelden …</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
