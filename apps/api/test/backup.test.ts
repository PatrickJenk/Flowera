import { readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createBackup, restoreBackup } from '../src/ops/backup.js';
import { ownerClient, resetDatabase } from './helpers.js';

const required = (key: string) => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} fehlt. Tests mit \`pnpm test\` starten.`);
  return value;
};
const source = required('TEST_SOURCE_SUPERUSER_URL');
const target = required('TEST_RESTORE_SUPERUSER_URL');
const targetApp = required('TEST_RESTORE_APP_URL');

let dir: string;

beforeAll(async () => {
  await resetDatabase();
  // Datei (bytea) und erledigter Auftrag (Trigger-geschützt) sollen mitgesichert werden.
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  await prisma.tenantAsset.create({
    data: { tenantId: energy.id, kind: 'logo', contentType: 'image/png', data: png, byteSize: png.length, sha256: 'a'.repeat(64) },
  });
  await prisma.$disconnect();
  dir = await mkdtemp(path.join(tmpdir(), 'flowera-backup-'));
});
afterAll(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function query<T extends pg.QueryResultRow>(connectionString: string, sql: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return (await client.query<T>(sql, params)).rows;
  } finally {
    await client.end();
  }
}

describe('Sicherung und Wiederherstellung (F12, ADR 0011)', () => {
  it('stellt alle Tabellen identisch wieder her und protokolliert das Ergebnis', async () => {
    const manifest = await createBackup(source, dir);
    const latest = readdirSync(new URL('../prisma/migrations/', import.meta.url), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort()
      .at(-1);
    expect(manifest.migrations.at(-1)).toBe(latest);
    const rows = Object.fromEntries(manifest.tables.map((t) => [t.name, t.rows]));
    expect(rows).toMatchObject({ tenant_assets: 1 });
    for (const table of [
      'tenants',
      'users',
      'contacts',
      'assets',
      'maintenance_orders',
      'maintenance_plans',
      'tasks',
      'time_entries',
      'audit_events',
    ]) {
      expect(rows[table], table).toBeGreaterThan(0);
    }

    const report = await restoreBackup(dir, target);
    expect(report.ok).toBe(true);
    expect(report.tables.every((t) => t.restoredRows === t.rows && t.restoredSha256 === t.sha256)).toBe(true);

    const [logo] = await query<{ data: Buffer }>(target, 'SELECT data FROM tenant_assets');
    expect(logo!.data.toString('hex')).toBe('89504e470d0a1a0a0000000d49484452');
    const completed = await query<{ n: number }>(target, "SELECT count(*)::int AS n FROM maintenance_orders WHERE status = 'completed'");
    expect(completed[0]!.n).toBe(1);
  });

  it('erhält Mandantentrennung und Schutzregeln in der wiederhergestellten Datenbank', async () => {
    const [energy] = await query<{ id: string }>(target, "SELECT id FROM tenants WHERE slug = 'demo-energie'");
    const app = new pg.Client({ connectionString: targetApp });
    await app.connect();
    try {
      expect((await app.query('SELECT count(*)::int AS n FROM contacts')).rows[0].n).toBe(0);
      await app.query('BEGIN');
      await app.query("SELECT set_config('app.tenant_id', $1, true)", [energy!.id]);
      const tenants = await app.query('SELECT DISTINCT tenant_id FROM contacts');
      expect(tenants.rows.map((r) => r.tenant_id)).toEqual([energy!.id]);
      await app.query('ROLLBACK');
    } finally {
      await app.end();
    }
    // Trigger sind nach dem Laden wieder aktiv: erledigte Aufträge bleiben unveränderlich.
    await expect(query(target, "UPDATE maintenance_orders SET title = 'x' WHERE status = 'completed'")).rejects.toThrow(/unveränderlich/);
  });

  it('überschreibt keine Daten und erkennt beschädigte Sicherungen', async () => {
    await expect(restoreBackup(dir, target)).rejects.toThrow(/nicht leer/);
    const file = path.join(dir, 'tables', 'contacts.jsonl');
    await writeFile(file, (await readFile(file, 'utf8')).replace('Demo', 'Xemo'));
    await expect(restoreBackup(dir, target)).rejects.toThrow(/beschädigt/);
  });
});
