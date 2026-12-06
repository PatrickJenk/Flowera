// Setzt die lokale Entwicklungsdatenbank zurück (löscht alle lokalen Daten!).
import { bootstrapDatabase, dbUrls, ensureDatabase, loadEnv } from './lib.mjs';

if (!process.argv.includes('--ja')) {
  console.log('Löscht die lokale Datenbank inklusive aller lokal erfassten Daten.\nBestätigen mit: pnpm db:reset --ja');
  process.exit(1);
}
const env = loadEnv();
if (env.DB_HOST !== '127.0.0.1' && env.DB_HOST !== 'localhost') throw new Error('Reset nur für lokale Datenbanken');
const pg = await ensureDatabase(env);
const { default: pgLib } = await import('pg');
const admin = new pgLib.Client({ connectionString: dbUrls(env).superuser });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${env.DB_NAME} WITH (FORCE)`);
await admin.end();
await bootstrapDatabase(env, env.DB_NAME);
console.log('[db] Zurückgesetzt. `pnpm dev` legt Schema und Demodaten neu an.');
if (pg) await pg.stop();
