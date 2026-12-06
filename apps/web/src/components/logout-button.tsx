'use client';
import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiSend } from '@/lib/client-api';

export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        await apiSend('POST', '/auth/logout').catch(() => undefined);
        router.replace('/login');
        router.refresh();
      }}
    >
      <LogOut className="size-4" aria-hidden />
      Abmelden
    </button>
  );
}
