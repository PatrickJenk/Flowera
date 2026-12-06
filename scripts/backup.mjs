// Sichert die lokale Entwicklungsdatenbank nach .backups/<Zeitpunkt>/ (ADR 0011).
// Enthält Personendaten (auch wenn synthetisch): Ordner nicht weitergeben, nicht einchecken.
import path from 'node:path';
import { dbUrls, ensureDatabase, loadEnv, root } from './lib.mjs';

const env = loadEnv();
if (env.DB_HOST !== '127.0.0.1' && env.DB_HOST !== 'localhost') throw new Error('Sicherung nur für lokale Datenbanken');
const { createBackup } = await import('../apps/api/dist/ops/backup.js');
const pg = await ensureDatabase(env);
try {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(root, '.backups', `${env.DB_NAME}-${stamp}`);
  const url = dbUrls(env).superuser.replace(/\/postgres$/, `/${env.DB_NAME}`);
  const manifest = await createBackup(url, dir);
  const rows = manifest.tables.reduce((sum, t) => sum + t.rows, 0);
  console.log(`[backup] ${manifest.tables.length} Tabellen, ${rows} Zeilen, Migrationsstand ${manifest.migrations.at(-1)}`);
  console.log(`[backup] Gespeichert in ${dir}`);
  console.log(`[backup] Wiederherstellen (neue Datenbank): pnpm db:restore "${dir}" --ja`);
} finally {
  if (pg) await pg.stop();
}
