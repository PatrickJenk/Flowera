// Führt Unit- und Integrationstests gegen eine frische Test-Datenbank aus.
import { bootstrapDatabase, ensureDatabase, loadEnv, migrate, root, run } from './lib.mjs';

const env = loadEnv();
const pg = await ensureDatabase(env);
let failed = false;
try {
  const urls = await bootstrapDatabase(env, 'flowera_test', { recreate: true });
  await migrate(urls);
  await run('pnpm', ['exec', 'vitest', 'run', ...process.argv.slice(2)], {
    cwd: root,
    env: {
      ...process.env,
      TEST_DATABASE_OWNER_URL: urls.owner,
      TEST_DATABASE_APP_URL: urls.app,
      TEST_DATABASE_PLATFORM_URL: urls.platform,
    },
  });
} catch (err) {
  failed = true;
  console.error(err.message);
} finally {
  if (pg) await pg.stop().catch(() => {});
}
process.exit(failed ? 1 : 0);
