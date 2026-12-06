// Startet nur die lokale Datenbank (Vordergrund, Ctrl+C beendet).
import { bootstrapDatabase, ensureDatabase, loadEnv, migrate } from './lib.mjs';

const env = loadEnv();
const pg = await ensureDatabase(env);
const urls = await bootstrapDatabase(env, env.DB_NAME);
if (process.argv.includes('--migrate')) await migrate(urls);
if (!pg) {
  console.log('[db] Datenbank lief bereits.');
  process.exit(0);
}
if (process.argv.includes('--once')) {
  await pg.stop();
  process.exit(0);
}
console.log('[db] Bereit. Ctrl+C zum Beenden.');
const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
