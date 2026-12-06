import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

/**
 * Logische Sicherung und Wiederherstellung für lokale Umgebungen (ADR 0011).
 * Das Schema entsteht beim Wiederherstellen aus den Migrationen; gesichert werden die Tabelleninhalte
 * als JSON Lines, gelesen in einer einzigen Transaktion (konsistenter Schnappschuss).
 * Verwendet eine Superuser-Verbindung; nur für lokale Datenbanken gedacht.
 */

export const BACKUP_FORMAT = 'flowera-backup/1';

export interface BackupTable {
  name: string;
  file: string;
  rows: number;
  sha256: string;
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  createdAt: string;
  database: string;
  migrations: string[];
  tables: BackupTable[];
}

export interface RestoreReport {
  format: typeof BACKUP_FORMAT;
  restoredAt: string;
  source: { createdAt: string; database: string };
  target: string;
  durationMs: number;
  tables: Array<BackupTable & { restoredRows: number; restoredSha256: string; ok: boolean }>;
  ok: boolean;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const ident = (name: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Ungültiger Tabellenname ${name}`);
  return `"${name}"`;
};

async function listTables(client: pg.ClientBase): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename",
  );
  return rows.map((r) => r.name);
}

async function listMigrations(client: pg.ClientBase): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(
    'SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY 1',
  );
  return rows.map((r) => r.name);
}

/** Tabelleninhalt als JSON Lines in stabiler Reihenfolge (UTC), damit Prüfsummen vergleichbar sind. */
async function exportTable(client: pg.ClientBase, table: string): Promise<{ text: string; rows: number }> {
  const { rows } = await client.query<{ j: string }>(`SELECT row_to_json(t)::text AS j FROM ${ident(table)} t ORDER BY 1`);
  return { text: rows.map((r) => r.j + '\n').join(''), rows: rows.length };
}

async function snapshot<T>(connectionString: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

/** Sichert alle Tabellen nach `dir` (wird angelegt) und schreibt `manifest.json`. */
export async function createBackup(connectionString: string, dir: string): Promise<BackupManifest> {
  await mkdir(path.join(dir, 'tables'), { recursive: true });
  return snapshot(connectionString, async (client) => {
    const database = (await client.query<{ db: string }>('SELECT current_database() AS db')).rows[0]!.db;
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      createdAt: new Date().toISOString(),
      database,
      migrations: await listMigrations(client),
      tables: [],
    };
    for (const table of await listTables(client)) {
      const { text, rows } = await exportTable(client, table);
      const file = `tables/${table}.jsonl`;
      await writeFile(path.join(dir, file), text, { encoding: 'utf8', mode: 0o600 });
      manifest.tables.push({ name: table, file, rows, sha256: sha256(text) });
    }
    await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), { encoding: 'utf8', mode: 0o600 });
    return manifest;
  });
}

export async function readManifest(dir: string): Promise<BackupManifest> {
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8')) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT) throw new Error(`Unbekanntes Sicherungsformat ${String(manifest.format)}`);
  return manifest;
}

/**
 * Stellt eine Sicherung in eine bereits migrierte, leere Datenbank wieder her und prüft das Ergebnis.
 * Bricht ab, wenn Dateien beschädigt sind, der Migrationsstand abweicht oder die Zieldatenbank Daten enthält.
 */
export async function restoreBackup(dir: string, targetConnectionString: string): Promise<RestoreReport> {
  const started = Date.now();
  const manifest = await readManifest(dir);
  const contents = new Map<string, string>();
  for (const table of manifest.tables) {
    const text = await readFile(path.join(dir, table.file), 'utf8');
    if (sha256(text) !== table.sha256) throw new Error(`Sicherung beschädigt: Prüfsumme von ${table.name} stimmt nicht`);
    contents.set(table.name, text);
  }

  const client = new pg.Client({ connectionString: targetConnectionString });
  await client.connect();
  let target: string;
  try {
    target = (await client.query<{ db: string }>('SELECT current_database() AS db')).rows[0]!.db;
    const migrations = await listMigrations(client);
    if (JSON.stringify(migrations) !== JSON.stringify(manifest.migrations)) {
      throw new Error(
        `Migrationsstand weicht ab (Sicherung: ${manifest.migrations.at(-1) ?? '–'}, Ziel: ${migrations.at(-1) ?? '–'}). Ziel zuerst passend migrieren.`,
      );
    }
    const tables = await listTables(client);
    const missing = manifest.tables.filter((t) => !tables.includes(t.name)).map((t) => t.name);
    if (missing.length) throw new Error(`Tabellen fehlen im Ziel: ${missing.join(', ')}`);
    for (const table of tables) {
      const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${ident(table)}`);
      if (rows[0]!.n > 0) throw new Error(`Zieldatenbank ist nicht leer (${table}). Wiederherstellung abgebrochen.`);
    }

    await client.query('BEGIN');
    try {
      // Trigger und Fremdschlüsselprüfungen sind während des Ladens aus: Die Reihenfolge der
      // Tabellen spielt so keine Rolle, und unveränderliche Datensätze lassen sich wieder einspielen.
      await client.query('SET LOCAL session_replication_role = replica');
      await client.query("SET LOCAL TIME ZONE 'UTC'");
      for (const table of manifest.tables) {
        const lines = contents.get(table.name)!.split('\n').filter(Boolean);
        for (let i = 0; i < lines.length; i += 500) {
          const batch = `[${lines.slice(i, i + 500).join(',')}]`;
          await client.query(
            `INSERT INTO ${ident(table.name)} SELECT * FROM json_populate_recordset(NULL::${ident(table.name)}, $1::json)`,
            [batch],
          );
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    }
  } finally {
    await client.end();
  }

  // Ergebnis unabhängig prüfen: erneut exportieren und mit dem Manifest vergleichen.
  const checked = await snapshot(targetConnectionString, async (c) => {
    const result: RestoreReport['tables'] = [];
    for (const table of manifest.tables) {
      const { text, rows } = await exportTable(c, table.name);
      const restoredSha256 = sha256(text);
      result.push({ ...table, restoredRows: rows, restoredSha256, ok: rows === table.rows && restoredSha256 === table.sha256 });
    }
    return result;
  });
  return {
    format: BACKUP_FORMAT,
    restoredAt: new Date().toISOString(),
    source: { createdAt: manifest.createdAt, database: manifest.database },
    target: target,
    durationMs: Date.now() - started,
    tables: checked,
    ok: checked.every((t) => t.ok),
  };
}
