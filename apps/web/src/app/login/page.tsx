import type { AuthOptions } from '@flowera/contracts';
import { Alert, buttonClass } from '@flowera/ui';
import type { Metadata } from 'next';
import Image from 'next/image';
import { apiGet } from '@/lib/server-api';
import { DevLogin } from './dev-login';

export const metadata: Metadata = { title: 'Anmelden' };

const ERRORS: Record<string, string> = {
  unbekannt: 'Für dieses Konto ist kein Zugang eingerichtet. Bitte wenden Sie sich an Ihre Administration.',
  provider: 'Die Anmeldung beim Identitätsanbieter ist fehlgeschlagen. Bitte erneut versuchen.',
  sitzung: 'Die Anmeldung ist abgelaufen. Bitte erneut versuchen.',
  'nicht-erreichbar': 'Der Anmeldedienst ist zurzeit nicht erreichbar. Bitte in einigen Minuten erneut versuchen.',
  mfa: 'Für Flowera Studio ist eine Anmeldung mit mehrstufiger Authentifizierung erforderlich.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { fehler } = await searchParams;
  const options = await apiGet<AuthOptions>('/auth/options');

  return (
    <main id="inhalt" className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center">
          <Image src="/brand/flowera-logo.svg" alt="Flowera" width={350} height={120} priority className="h-auto w-44" />
          <p className="mt-1 text-sm text-muted">Software that grows with you.</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-lg font-semibold text-ink">Anmelden</h1>
          <div className="mt-4 space-y-4">
            {fehler && <Alert tone="danger">{ERRORS[fehler] ?? 'Die Anmeldung ist fehlgeschlagen.'}</Alert>}
            {!options.ok && (
              <Alert tone="danger" title="Server nicht erreichbar">
                {options.error.message}
              </Alert>
            )}
            {options.ok && options.data.oidc && (
              <a href="/api/v1/auth/oidc/login" className={buttonClass('primary', 'md', 'w-full')}>
                Mit Unternehmenskonto anmelden
              </a>
            )}
            {options.ok && options.data.devLogin && <DevLogin users={options.data.devLogin.users} />}
            {options.ok && !options.data.oidc && !options.data.devLogin && <Alert tone="warning">Keine Anmeldemethode konfiguriert.</Alert>}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted">Flowera Plattform · Schweiz</p>
      </div>
    </main>
  );
}
