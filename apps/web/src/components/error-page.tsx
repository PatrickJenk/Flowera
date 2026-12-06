import { buttonClass } from '@flowera/ui';
import { ShieldAlert, ServerCrash, SearchX } from 'lucide-react';
import Link from 'next/link';

/** Verständliche Fehlerseite für 403, 404 und Serverfehler. */
export function ErrorPage({ status, message }: { status: number; message?: string }) {
  const content =
    status === 403
      ? {
          icon: <ShieldAlert className="size-8" />,
          title: 'Kein Zugriff',
          text: message ?? 'Sie haben keine Berechtigung für diesen Bereich.',
        }
      : status === 404
        ? {
            icon: <SearchX className="size-8" />,
            title: 'Nicht gefunden',
            text: message ?? 'Der gesuchte Eintrag existiert nicht oder wurde gelöscht.',
          }
        : {
            icon: <ServerCrash className="size-8" />,
            title: 'Etwas ist schiefgelaufen',
            text: message ?? 'Bitte versuchen Sie es später erneut.',
          };
  return (
    <main id="inhalt" className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 text-subtle" aria-hidden>
        {content.icon}
      </div>
      <h1 className="text-xl font-semibold text-ink">{content.title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{content.text}</p>
      <Link href="/" className={buttonClass('secondary', 'md', 'mt-6')}>
        Zur Startseite
      </Link>
    </main>
  );
}
