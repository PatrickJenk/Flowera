import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';

/**
 * Playwright beendet nur den Webserver-Prozess. Hat `scripts/dev.mjs --e2e` die
 * eingebettete Datenbank selbst gestartet (Markierungsdatei), wird sie hier über
 * pg_ctl gestoppt. Eine bereits vorher laufende Entwicklungsdatenbank bleibt bestehen.
 */
export default async function globalTeardown(): Promise<void> {
  const marker = path.resolve('.tools', 'e2e-db-started');
  if (!existsSync(marker)) return;
  rmSync(marker, { force: true });
  // @ts-expect-error Skriptmodul ohne Typdeklaration
  const { loadEnv, stopDatabase } = await import('../../scripts/lib.mjs');
  stopDatabase(loadEnv());
}
