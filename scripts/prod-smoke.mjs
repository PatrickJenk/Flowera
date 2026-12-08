// Rauchtest der Produktionspakete ohne Docker (Meilenstein 9, ADR 0014).
// Baut genau das, was in die Images kommt (API: `pnpm deploy --prod`, Web: Next.js standalone),
// startet beides gegen eine frische Datenbank und prüft das Zusammenspiel über den Web-Origin.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { bootstrapDatabase, ensureDatabase, loadEnv, root, run } from './lib.mjs';

const WEB_PORT = 3200;
const API_PORT = 4200;
const DB = 'flowera_smoke_test';
const out = path.join(root, '.tools', 'smoke');
const webDir = path.join(root, 'apps', 'web');

const env = loadEnv();
const pg = await ensureDatabase(env);
const children = [];
let failed = false;

function start(name, args, options) {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], ...options });
  child.stdout.on('data', (d) => process.stdout.write(`[${name}] ${d}`));
  child.stderr.on('data', (d) => process.stderr.write(`[${name}] ${d}`));
  children.push(child);
  return child;
}

async function waitFor(url, seconds = 90) {
  for (let i = 0; i < seconds * 2; i++) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.status < 500) return;
    } catch {
      // noch nicht bereit
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Zeitüberschreitung: ${url}`);
}

const results = [];
async function check(label, fn) {
  try {
    await fn();
    results.push(`ok      ${label}`);
  } catch (err) {
    failed = true;
    results.push(`FEHLER  ${label}: ${err.message}`);
  }
}
const expectEq = (actual, expected, what) => {
  if (actual !== expected) throw new Error(`${what}: erwartet ${expected}, erhalten ${actual}`);
};

try {
  console.log('[smoke] Build (API und Web)');
  await run('pnpm', ['build'], { cwd: root });

  console.log('[smoke] Produktionspakete erstellen');
  rmSync(out, { recursive: true, force: true });
  await run('pnpm', ['--filter', '@flowera/api', 'deploy', '--prod', '--legacy', path.join(out, 'api')], { cwd: root });
  await run('pnpm', ['--filter', '@flowera/api', 'deploy', '--legacy', path.join(out, 'migrate')], { cwd: root });
  // Web: Standalone-Ausgabe an Ort und Stelle (pnpm-Verknüpfungen sind unter Windows absolut und
  // überstehen kein Kopieren; im Image wird mit node-linker=hoisted gebaut, siehe apps/web/Dockerfile).
  const standalone = path.join(webDir, '.next', 'standalone');
  cpSync(path.join(webDir, '.next', 'static'), path.join(standalone, 'apps', 'web', '.next', 'static'), { recursive: true });
  cpSync(path.join(webDir, 'public'), path.join(standalone, 'apps', 'web', 'public'), { recursive: true });
  for (const required of ['api/dist/main.js', 'api/dist/generated/prisma', 'api/node_modules/@flowera/contracts/dist/index.js']) {
    if (!existsSync(path.join(out, required))) throw new Error(`Fehlt im Paket: ${required}`);
  }
  // Entwicklungswerkzeuge dürfen nicht im API-Paket sein.
  for (const devOnly of ['prisma', 'vitest', 'supertest', 'oidc-provider']) {
    if (existsSync(path.join(out, 'api', 'node_modules', devOnly))) throw new Error(`Entwicklungspaket im API-Paket: ${devOnly}`);
  }

  console.log('[smoke] Datenbank, Migrationen und Demodaten');
  const urls = await bootstrapDatabase(env, DB, { recreate: true });
  // Migrationen aus dem Migrationspaket, mit demselben Befehl wie im Image (Ziel «migrate»).
  await run(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    cwd: path.join(out, 'migrate'),
    env: { ...process.env, DATABASE_OWNER_URL: urls.owner },
  });
  // Demodaten aus dem Produktionspaket (prüft zugleich den Prisma Client im Paket).
  await run(process.execPath, ['dist/seed.js'], {
    cwd: path.join(out, 'api'),
    env: { ...process.env, NODE_ENV: 'development', DATABASE_OWNER_URL: urls.owner },
  });

  const webOrigin = `http://localhost:${WEB_PORT}`;
  start('api', ['dist/main.js'], {
    cwd: path.join(out, 'api'),
    env: {
      ...process.env,
      // Lokaler Testmodus braucht NODE_ENV=development; Produktion verlangt OIDC und HTTPS (fail closed).
      NODE_ENV: 'development',
      API_HOST: '127.0.0.1',
      API_PORT: String(API_PORT),
      WEB_ORIGIN: webOrigin,
      DATABASE_APP_URL: urls.app,
      DATABASE_PLATFORM_URL: urls.platform,
      FLOWERA_DEV_AUTH: 'enabled',
      MAINTENANCE_SCHEDULER_MINUTES: '0',
    },
  });
  start('web', ['apps/web/server.js'], {
    cwd: standalone,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(WEB_PORT),
      HOSTNAME: '127.0.0.1',
      API_INTERNAL_URL: `http://127.0.0.1:${API_PORT}`,
    },
  });
  if (!existsSync(path.join(standalone, 'apps', 'web', 'server.js'))) throw new Error('Standalone-Server fehlt');
  await waitFor(`http://127.0.0.1:${API_PORT}/api/v1/health`);
  await waitFor(`${webOrigin}/login`);

  console.log('[smoke] Prüfungen');
  await check('Login-Seite mit Sicherheits-Headern', async () => {
    const res = await fetch(`${webOrigin}/login`);
    expectEq(res.status, 200, 'Status');
    const csp = res.headers.get('content-security-policy') ?? '';
    if (!csp.includes("frame-ancestors 'none'") || csp.includes('unsafe-eval')) throw new Error(`CSP unerwartet: ${csp}`);
    expectEq(res.headers.get('x-powered-by'), null, 'X-Powered-By');
  });
  await check('API über den Web-Origin (Laufzeit-Weiterleitung)', async () => {
    const res = await fetch(`${webOrigin}/api/v1/health`);
    expectEq(res.status, 200, 'Status');
    expectEq((await res.json()).status, 'ok', 'Antwort');
  });
  let cookie = '';
  await check('Anmeldung im Testmodus über den Web-Origin', async () => {
    const res = await fetch(`${webOrigin}/api/v1/auth/dev-login`, {
      method: 'POST',
      headers: { origin: webOrigin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'marco.brunner@demo-energie.example' }),
    });
    expectEq(res.status, 204, 'Status');
    cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
    if (!cookie) throw new Error('Kein Session-Cookie');
  });
  await check('Dashboard serverseitig gerendert', async () => {
    const res = await fetch(`${webOrigin}/t/demo-energie`, { headers: { cookie } });
    expectEq(res.status, 200, 'Status');
    const html = await res.text();
    if (!html.includes('Guten Tag, Marco')) throw new Error('Begrüssung fehlt');
  });
  await check('Fachdaten (Aufgaben, Wartungspläne) mit RLS', async () => {
    for (const p of ['tasks', 'maintenance-plans']) {
      const res = await fetch(`${webOrigin}/api/v1/t/demo-energie/${p}`, { headers: { cookie } });
      expectEq(res.status, 200, `${p} Status`);
      if ((await res.json()).total < 1) throw new Error(`${p}: keine Daten`);
    }
    const foreign = await fetch(`${webOrigin}/api/v1/t/demo-ingenieure/tasks`, { headers: { cookie } });
    expectEq(foreign.status, 403, 'Fremder Mandant');
  });
  await check('Statische Dateien und Logo', async () => {
    const html = await (await fetch(`${webOrigin}/login`)).text();
    const asset = /\/_next\/static\/[^"']+\.(?:js|css)/.exec(html)?.[0];
    if (!asset) throw new Error('Kein statisches Asset gefunden');
    expectEq((await fetch(`${webOrigin}${asset}`)).status, 200, 'Asset');
    expectEq((await fetch(`${webOrigin}/favicon.ico`)).status, 200, 'Favicon');
  });
  await check('Produktionsmodus der API verweigert Start ohne OIDC (fail closed)', async () => {
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, ['dist/main.js'], {
        cwd: path.join(out, 'api'),
        env: {
          ...process.env,
          NODE_ENV: 'production',
          API_PORT: String(API_PORT + 1),
          WEB_ORIGIN: 'https://flowera.example',
          DATABASE_APP_URL: urls.app,
          DATABASE_PLATFORM_URL: urls.platform,
          FLOWERA_DEV_AUTH: 'disabled',
        },
        stdio: 'ignore',
      });
      const timer = setTimeout(() => {
        child.kill();
        resolve('läuft');
      }, 15_000);
      child.on('exit', (c) => {
        clearTimeout(timer);
        resolve(c);
      });
    });
    if (code === 0 || code === 'läuft') throw new Error(`Exit-Code ${code}`);
  });
} catch (err) {
  failed = true;
  results.push(`FEHLER  ${err.message}`);
} finally {
  for (const child of children) child.kill();
  if (pg) await pg.stop();
  console.log(`\n[smoke] Ergebnis\n${results.join('\n')}`);
  process.exitCode = failed ? 1 : 0;
}
