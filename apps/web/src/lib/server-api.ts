import 'server-only';
import type { ApiError } from '@flowera/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const API = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

/**
 * Lesender API-Aufruf aus Server Components mit der Session des Browsers.
 * 401 führt zur Anmeldung; alle anderen Fehler werden an die Seite zurückgegeben.
 */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const cookieHeader = (await cookies()).toString();
  let res: Response;
  try {
    res = await fetch(`${API}/api/v1${path}`, { headers: { cookie: cookieHeader }, cache: 'no-store' });
  } catch {
    return {
      ok: false,
      status: 503,
      error: { code: 'API_UNAVAILABLE', message: 'Der Server ist nicht erreichbar. Bitte später erneut versuchen.' },
    };
  }
  if (res.status === 401) redirect('/login');
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as ApiError | null;
    return { ok: false, status: res.status, error: error ?? { code: 'ERROR', message: 'Unerwarteter Fehler' } };
  }
  return { ok: true, data: (await res.json()) as T };
}
