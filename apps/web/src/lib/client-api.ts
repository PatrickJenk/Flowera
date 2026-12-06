'use client';
import type { ApiError } from '@flowera/contracts';

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiError,
  ) {
    super(body.message);
  }
  get fields(): Record<string, string> {
    return this.body.fields ?? {};
  }
}

/** Aufrufe aus dem Browser (gleicher Origin, Session-Cookie), v. a. zustandsändernde. */
export async function apiSend<T = void>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiClientError(0, { code: 'NETWORK', message: 'Keine Verbindung zum Server. Bitte erneut versuchen.' });
  }
  if (res.status === 401) {
    // Sitzung abgelaufen: vollständiger Neuladevorgang zur Anmeldung
    window.location.assign(new URL('/login', window.location.origin));
    throw new ApiClientError(401, { code: 'UNAUTHENTICATED', message: 'Sitzung abgelaufen' });
  }
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiClientError(res.status, error ?? { code: 'ERROR', message: 'Unerwarteter Fehler' });
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
