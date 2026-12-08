// Lokaler Entwicklungsstart: Datenbank, Migrationen, Demodaten, API und Web.
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { apiDir, bootstrapDatabase, ensureDatabase, loadEnv, migrate, root, run } from './lib.mjs';

const e2e = process.argv.includes('--e2e');
const env = loadEnv();
if (e2e) Object.assign(env, { WEB_PORT: '3100', API_PORT: '4100' });
const pg = await ensureDatabase(env);
// Markierung für tests/e2e/global-teardown.ts: nur selbst gestartete Instanzen werden dort gestoppt.
const e2eMarker = path.join(root, '.tools', 'e2e-db-started');
if (e2e) {
  if (pg) writeFileSync(e2eMarker, String(process.pid));
  else rmSync(e2eMarker, { force: true });
}
// E2E Tests: eigene, jeweils frisch erstellte Datenbank
const urls = await bootstrapDatabase(env, e2e ? 'flowera_e2e' : env.DB_NAME, { recreate: e2e });
await migrate(urls);
await run('pnpm', ['build:api'], { cwd: root });
await run('node', ['dist/seed.js'], { cwd: apiDir, env: { ...process.env, NODE_ENV: 'development', DATABASE_OWNER_URL: urls.owner } });

const webOrigin = `http://localhost:${env.WEB_PORT}`;
const apiEnv = {
  ...process.env,
  NODE_ENV: 'development',
  API_HOST: '127.0.0.1',
  API_PORT: env.API_PORT,
  WEB_ORIGIN: webOrigin,
  DATABASE_APP_URL: urls.app,
  DATABASE_PLATFORM_URL: urls.platform,
  FLOWERA_DEV_AUTH: e2e ? 'enabled' : (env.FLOWERA_DEV_AUTH ?? 'disabled'),
  ...(env.MAINTENANCE_SCHEDULER_MINUTES ? { MAINTENANCE_SCHEDULER_MINUTES: env.MAINTENANCE_SCHEDULER_MINUTES } : {}),
  // E2E: Wartungspläne nur auf Knopfdruck, damit Auftragsnummern in den Tests feststehen.
  ...(e2e ? { RATE_LIMIT_PER_MINUTE: '10000', AUTH_RATE_LIMIT_PER_MINUTE: '1000', MAINTENANCE_SCHEDULER_MINUTES: '0' } : {}),
  OIDC_ISSUER: env.OIDC_ISSUER ?? '',
  OIDC_CLIENT_ID: env.OIDC_CLIENT_ID ?? '',
  OIDC_CLIENT_SECRET: env.OIDC_CLIENT_SECRET ?? '',
  OIDC_EMAIL_VERIFIED_CLAIM: env.OIDC_EMAIL_VERIFIED_CLAIM ?? '',
  OIDC_ADMIN_REQUIRED_AMR: env.OIDC_ADMIN_REQUIRED_AMR ?? '',
};
// Leere Werte entfernen, damit die Standardwerte der API gelten.
for (const key of ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_EMAIL_VERIFIED_CLAIM', 'OIDC_ADMIN_REQUIRED_AMR']) {
  if (!apiEnv[key]) delete apiEnv[key];
}

const children = [];
const start = (name, command, args, options) => {
  const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32', ...options });
  child.on('exit', (code) => {
    if (!stopping) console.log(`[${name}] beendet (${code})`);
  });
  children.push(child);
};
let stopping = false;

if (!e2e) start('tsc', 'pnpm', ['exec', 'tsc', '-b', 'apps/api', '--watch', '--preserveWatchOutput'], { cwd: root });
start('api', 'node', e2e ? ['dist/main.js'] : ['--watch', 'dist/main.js'], { cwd: apiDir, env: apiEnv });
start('web', 'pnpm', ['--filter', '@flowera/web', 'dev', '--port', env.WEB_PORT], {
  cwd: root,
  env: { ...process.env, API_INTERNAL_URL: `http://127.0.0.1:${env.API_PORT}`, ...(e2e ? { NEXT_DIST_DIR: '.next-e2e' } : {}) },
});

console.log(`\n  Flowera läuft: ${webOrigin}\n  API Dokumentation: http://127.0.0.1:${env.API_PORT}/api/docs\n  Beenden mit Ctrl+C\n`);

const shutdown = async () => {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  }
  if (pg) await pg.stop().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
