// Führt Unit- und Integrationstests gegen eine frische Test-Datenbank aus.
import { bootstrapDatabase, ensureDatabase, loadEnv, migrate, root, run } from './lib.mjs';

const env = loadEnv();
const pg = await ensureDatabase(env);
let failed = false;
try {
  const urls = await bootstrapDatabase(env, 'flowera_test', { recreate: true });
  await migrate(urls);
  // Leere, migrierte Zieldatenbank für den Wiederherstellungstest (ADR 0011)
  const restoreUrls = await bootstrapDatabase(env, 'flowera_restore_test', { recreate: true });
  await migrate(restoreUrls);
  const superuserFor = (db) => urls.superuser.replace(/\/postgres$/, `/${db}`);
  await run('pnpm', ['exec', 'vitest', 'run', ...process.argv.slice(2)], {
    cwd: root,
    env: {
      ...process.env,
      TEST_DATABASE_OWNER_URL: urls.owner,
      TEST_DATABASE_APP_URL: urls.app,
      TEST_DATABASE_PLATFORM_URL: urls.platform,
      TEST_SOURCE_SUPERUSER_URL: superuserFor('flowera_test'),
      TEST_RESTORE_SUPERUSER_URL: superuserFor('flowera_restore_test'),
      TEST_RESTORE_APP_URL: restoreUrls.app,
    },
  });
} catch (err) {
  failed = true;
  console.error(err.message);
} finally {
  if (pg) await pg.stop().catch(() => {});
}
process.exit(failed ? 1 : 0);
