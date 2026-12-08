/**
 * Teiltextsuche ohne Platzhalter: Prisma reicht `contains` als LIKE-Muster weiter, ohne
 * `%` und `_` zu maskieren. Diese Zeichen (und das Escape-Zeichen selbst) werden hier
 * als normaler Text behandelt.
 */
export function containsText(q: string): { contains: string; mode: 'insensitive' } {
  return { contains: q.replace(/[\\%_]/g, (char) => `\\${char}`), mode: 'insensitive' };
}
