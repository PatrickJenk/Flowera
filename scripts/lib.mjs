// Gemeinsame Hilfsfunktionen für lokale Entwicklungsskripte (nicht für Produktion).
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const apiDir = path.join(root, 'apps', 'api');

const PASSWORD_KEYS = ['DB_SUPERUSER_PASSWORD', 'DB_OWNER_PASSWORD', 'DB_APP_PASSWORD', 'DB_PLATFORM_PASSWORD'];

/** Lädt .env; erstellt sie aus .env.example mit zufälligen lokalen Passwörtern. */
export function loadEnv() {
  const file = path.join(root, '.env');
  if (!existsSync(file)) {
    let text = readFileSync(path.join(root, '.env.example'), 'utf8');
    for (const key of PASSWORD_KEYS) {
      text = text.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${randomBytes(18).toString('hex')}`);
    }
    writeFileSync(file, text, { mode: 0o600 });
    console.log('[setup] .env mit zufälligen lokalen Passwörtern erstellt');
  }
  const env = { ...parseEnv(readFileSync(file, 'utf8')), ...pickDefined(process.env) };
  for (const key of PASSWORD_KEYS) if (!env[key]) throw new Error(`${key} fehlt in .env`);
  return env;
}

function pickDefined(source) {
  return Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ''));
}

export function dbUrls(env, database = env.DB_NAME) {
  const base = (user, password, db) => `postgresql://${user}:${encodeURIComponent(password)}@${env.DB_HOST}:${env.DB_PORT}/${db}`;
  return {
    superuser: base('postgres', env.DB_SUPERUSER_PASSWORD, 'postgres'),
    owner: base('flowera_owner', env.DB_OWNER_PASSWORD, database),
    app: base('flowera_app', env.DB_APP_PASSWORD, database),
    platform: base('flowera_platform', env.DB_PLATFORM_PASSWORD, database),
  };
}

export function portOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host }, () => (socket.destroy(), resolve(true)));
    socket.on('error', () => resolve(false));
    socket.setTimeout(1000, () => (socket.destroy(), resolve(false)));
  });
}

/** Startet die eingebettete PostgreSQL Instanz, falls der Port noch frei ist. */
export async function ensureDatabase(env) {
  const port = Number(env.DB_PORT);
  if (await portOpen(port, env.DB_HOST)) {
    try {
      await assertDatabaseResponds(env);
      return null;
    } catch (err) {
      // Eine hängende eigene Instanz (z. B. nach abgebrochenem Testlauf) wird beendet.
      if (env.DB_MODE !== 'embedded' || !stopDatabase(env)) throw err;
      console.log('[db] Hängende lokale Instanz beendet, starte neu');
    }
  }
  if (env.DB_MODE !== 'embedded') {
    throw new Error(`Keine Datenbank auf ${env.DB_HOST}:${port} erreichbar. Mit Docker: docker compose up -d db`);
  }
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const databaseDir = dataDir(env);
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: 'postgres',
    password: env.DB_SUPERUSER_PASSWORD,
    port,
    persistent: true,
    authMethod: 'scram-sha-256',
    // Kein logging_collector: embedded-postgres erkennt den Start an der Meldung auf stderr.
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'timezone=UTC'],
    onLog: () => {},
    onError: (message) => process.stderr.write(`[db] ${message}\n`),
  });
  if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) {
    console.log(`[db] Initialisiere PostgreSQL in ${databaseDir}`);
    await pg.initialise();
  }
  await pg.start();
  console.log(`[db] PostgreSQL läuft auf ${env.DB_HOST}:${port}`);
  return pg;
}

function dataDir(env) {
  return env.DB_DATA_DIR || path.join(root, '.tools', 'pgdata');
}

/**
 * Beendet die eingebettete Instanz dieses Projekts über pg_ctl (identifiziert über
 * postmaster.pid im Datenverzeichnis; andere PostgreSQL Instanzen bleiben unberührt).
 * Liefert true, wenn eine Instanz beendet wurde.
 */
export function stopDatabase(env) {
  const dir = dataDir(env);
  if (!existsSync(path.join(dir, 'postmaster.pid'))) return false;
  const platform = process.platform === 'win32' ? 'windows' : process.platform;
  const requireFromPg = createRequire(createRequire(import.meta.url).resolve('embedded-postgres'));
  // Paketwurzel über den Einstiegspunkt finden (package.json ist nicht exportiert).
  let pkgDir = path.dirname(requireFromPg.resolve(`@embedded-postgres/${platform}-${process.arch}`));
  while (!existsSync(path.join(pkgDir, 'native')) && path.dirname(pkgDir) !== pkgDir) pkgDir = path.dirname(pkgDir);
  const pgCtl = path.join(pkgDir, 'native', 'bin', process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  const ctl = (...args) => {
    try {
      execFileSync(pgCtl, [...args, '-D', dir], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };
  // Exit-Code 3: keine laufende Instanz (z. B. veraltete postmaster.pid)
  if (!ctl('status')) return false;
  return ctl('stop', '-m', 'fast', '-w', '-t', '20') || ctl('stop', '-m', 'immediate', '-w', '-t', '20');
}

/** Prüft eine bereits laufende Instanz, statt bei einem hängenden Prozess endlos zu warten. */
async function assertDatabaseResponds(env) {
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: dbUrls(env).superuser, connectionTimeoutMillis: 5000, query_timeout: 5000 });
  try {
    await client.connect();
    await client.query('SELECT 1');
  } catch (err) {
    throw new Error(
      `Port ${env.DB_PORT} ist belegt, aber PostgreSQL antwortet nicht (${err.message}). ` +
        'Verwaisten postgres.exe-Prozess beenden oder DB_PORT ändern.',
    );
  } finally {
    await client.end().catch(() => {});
  }
}

/** Legt Rollen und Datenbank idempotent an (lokal, mit Superuser). */
export async function bootstrapDatabase(env, database, { recreate = false } = {}) {
  const { default: pg } = await import('pg');
  const urls = dbUrls(env, database);
  const admin = new pg.Client({ connectionString: urls.superuser });
  await admin.connect();
  const lit = (value) => `'${String(value).replaceAll("'", "''")}'`;
  if (!/^[a-z_][a-z0-9_]*$/.test(database)) throw new Error(`Ungültiger Datenbankname ${database}`);
  try {
    const roles = [
      ['flowera_owner', env.DB_OWNER_PASSWORD, 'NOSUPERUSER NOCREATEROLE NOBYPASSRLS'],
      ['flowera_app', env.DB_APP_PASSWORD, 'NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS'],
      ['flowera_platform', env.DB_PLATFORM_PASSWORD, 'NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS'],
    ];
    for (const [name, password, flags] of roles) {
      const exists = await admin.query('select 1 from pg_roles where rolname = $1', [name]);
      const verb = exists.rowCount ? 'ALTER' : 'CREATE';
      await admin.query(`${verb} ROLE ${name} LOGIN ${flags} PASSWORD ${lit(password)}`);
    }
    if (recreate) {
      if (!/_(test|e2e)$/.test(database)) throw new Error('Nur Test-Datenbanken dürfen neu erstellt werden');
      await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    }
    const exists = await admin.query('select 1 from pg_database where datname = $1', [database]);
    if (!exists.rowCount) {
      await admin.query(`CREATE DATABASE ${database} OWNER flowera_owner ENCODING 'UTF8' TEMPLATE template0`);
      await admin.query(`REVOKE ALL ON DATABASE ${database} FROM PUBLIC`);
      await admin.query(`GRANT CONNECT ON DATABASE ${database} TO flowera_app, flowera_platform`);
    }
  } finally {
    await admin.end();
  }
  const db = new pg.Client({ connectionString: urls.superuser.replace(/\/postgres$/, `/${database}`) });
  await db.connect();
  try {
    await db.query('ALTER SCHEMA public OWNER TO flowera_owner');
    await db.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    await db.query('GRANT USAGE ON SCHEMA public TO flowera_app, flowera_platform');
  } finally {
    await db.end();
  }
  return urls;
}

export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32', ...options });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(' ')} -> ${code}`))));
  });
}

export async function migrate(urls) {
  await run('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_OWNER_URL: urls.owner },
  });
}
