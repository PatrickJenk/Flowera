// Stellt eine Sicherung wieder her (ADR 0011). Standard: in eine NEUE Datenbank.
//   pnpm db:restore <ordner> --ja              -> neue Datenbank <DB_NAME>_restore_<zeit>
//   pnpm db:restore <ordner> --ja --ersetzen   -> ersetzt die Entwicklungsdatenbank (löscht deren Daten!)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { bootstrapDatabase, dbUrls, ensureDatabase, loadEnv, migrate } from './lib.mjs';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
if (!dir || !args.includes('--ja')) {
  console.log('Verwendung: pnpm db:restore <ordner> --ja [--ersetzen]');
  console.log('Ohne --ersetzen wird in eine neue Datenbank wiederhergestellt; bestehende Daten bleiben unberührt.');
  process.exit(1);
}
const env = loadEnv();
if (env.DB_HOST !== '127.0.0.1' && env.DB_HOST !== 'localhost') throw new Error('Wiederherstellung nur für lokale Datenbanken');
const { restoreBackup, readManifest } = await import('../apps/api/dist/ops/backup.js');
const manifest = await readManifest(path.resolve(dir));
const replace = args.includes('--ersetzen');
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const target = replace ? env.DB_NAME : `${env.DB_NAME}_restore_${stamp}`;

const pgServer = await ensureDatabase(env);
try {
  const { default: pgLib } = await import('pg');
  const admin = new pgLib.Client({ connectionString: dbUrls(env).superuser });
  await admin.connect();
  try {
    const exists = (await admin.query('select 1 from pg_database where datname = $1', [target])).rowCount;
    if (exists && !replace) throw new Error(`Datenbank ${target} existiert bereits`);
    if (exists && replace) {
      console.log(`[restore] Ersetze ${target} (laufende Verbindungen werden getrennt)`);
      await admin.query(`DROP DATABASE ${target} WITH (FORCE)`);
    }
  } finally {
    await admin.end();
  }
  const urls = await bootstrapDatabase(env, target);
  await migrate(urls);
  const report = await restoreBackup(path.resolve(dir), urls.superuser.replace(/\/postgres$/, `/${target}`));
  const file = path.join(path.resolve(dir), `restore-protokoll-${stamp}.json`);
  writeFileSync(file, JSON.stringify(report, null, 2), { mode: 0o600 });
  for (const t of report.tables) console.log(`[restore] ${t.ok ? 'ok    ' : 'FEHLER'} ${t.name}: ${t.restoredRows}/${t.rows}`);
  console.log(`[restore] Quelle ${manifest.database} vom ${manifest.createdAt} -> ${target} in ${report.durationMs} ms`);
  console.log(`[restore] Protokoll: ${file}`);
  if (!replace) console.log(`[restore] Anschauen: DB_NAME=${target} pnpm dev`);
  if (!report.ok) process.exitCode = 1;
} finally {
  if (pgServer) await pgServer.stop();
}
