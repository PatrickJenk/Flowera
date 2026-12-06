'use client';
import { Button } from '@flowera/ui';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="inhalt" className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-semibold text-ink">Etwas ist schiefgelaufen</h1>
      <p className="mt-2 max-w-md text-sm text-muted">Die Seite konnte nicht geladen werden. Bitte versuchen Sie es erneut.</p>
      <Button className="mt-6" onClick={reset}>
        Erneut versuchen
      </Button>
    </main>
  );
}
