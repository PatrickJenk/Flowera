import { type NextRequest, NextResponse } from 'next/server';

/**
 * Browser sprechen nur mit dem Web-Origin (gleicher Origin für Cookies und CSRF-Prüfung).
 * Anfragen an /api werden serverseitig an die interne API weitergeleitet. Die Adresse wird
 * zur Laufzeit gelesen (API_INTERNAL_URL), nicht beim Build, damit ein Image überall läuft.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!pathname.startsWith('/api/')) return NextResponse.next();
  // Nur Pfad und Query werden übernommen; Protokoll und Host stammen immer aus API_INTERNAL_URL.
  const target = new URL(process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000');
  target.pathname = pathname;
  target.search = search;
  return NextResponse.rewrite(target);
}

export const config = { matcher: '/api/:path*' };
