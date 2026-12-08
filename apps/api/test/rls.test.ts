import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ownerClient, resetDatabase, urls } from './helpers.js';

/**
 * Prüft die Mandantentrennung direkt in der Datenbank, unabhängig von der API.
 * Damit bleibt die Trennung auch bei einem Fehler im Anwendungscode bestehen.
 */
let ids: {
  energy: string;
  engineering: string;
  energyCompany: string;
  engineeringCompany: string;
  energyPerson: string;
  engineeringRole: string;
  energyProject: string;
  engineeringProject: string;
  energyMember: string;
  energyAdmin: string;
  engineeringMember: string;
};
const appPool = new pg.Pool({ connectionString: urls.app, max: 1 });
const platformPool = new pg.Pool({ connectionString: urls.platform, max: 1 });

async function asTenant<T>(tenantId: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await appPool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const pgCode = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (err: { code?: string }) => err.code,
  );

beforeAll(async () => {
  await resetDatabase();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  const find = (tenantId: string, type: 'company' | 'person') => prisma.contact.findFirstOrThrow({ where: { tenantId, type } });
  ids = {
    energy: energy.id,
    engineering: engineering.id,
    energyCompany: (await find(energy.id, 'company')).id,
    engineeringCompany: (await find(engineering.id, 'company')).id,
    energyPerson: (await find(energy.id, 'person')).id,
    engineeringRole: (await prisma.role.findFirstOrThrow({ where: { tenantId: engineering.id, key: 'admin' } })).id,
    energyProject: (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, status: 'active' } })).id,
    engineeringProject: (await prisma.project.findFirstOrThrow({ where: { tenantId: engineering.id } })).id,
    energyMember: (await prisma.user.findUniqueOrThrow({ where: { email: 'marco.brunner@demo-energie.example' } })).id,
    energyAdmin: (await prisma.user.findUniqueOrThrow({ where: { email: 'anna.keller@demo-energie.example' } })).id,
    engineeringMember: (await prisma.user.findUniqueOrThrow({ where: { email: 'sara.huber@demo-ingenieure.example' } })).id,
  };
  await prisma.$disconnect();
});

afterAll(async () => {
  await appPool.end();
  await platformPool.end();
});

describe('Datenbankrollen', () => {
  it('Laufzeitrollen sind weder Superuser noch RLS-Ausnahme noch Tabelleneigentümer', async () => {
    const { rows } = await platformPool.query(
      "SELECT rolname, rolsuper, rolbypassrls, rolcreaterole FROM pg_roles WHERE rolname IN ('flowera_app','flowera_platform')",
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toMatchObject({ rolsuper: false, rolbypassrls: false, rolcreaterole: false });
    const owners = await platformPool.query("SELECT DISTINCT tableowner FROM pg_tables WHERE schemaname = 'public'");
    expect(owners.rows.map((r) => r.tableowner)).toEqual(['flowera_owner']);
  });
  it('RLS ist auf allen Tabellen aktiv', async () => {
    const { rows } = await platformPool.query(
      "SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity AND relname <> '_prisma_migrations'",
    );
    expect(rows).toEqual([]);
  });
});

describe('Datenebene (flowera_app)', () => {
  it('sieht ohne Mandantenkontext nichts', async () => {
    const { rows } = await appPool.query('SELECT count(*)::int AS n FROM contacts');
    expect(rows[0].n).toBe(0);
    expect((await appPool.query('SELECT count(*)::int AS n FROM tenants')).rows[0].n).toBe(0);
  });

  it('sieht nur Daten des eigenen Mandanten', async () => {
    const tenants = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM contacts'));
    expect(tenants.rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    const foreign = await asTenant(ids.energy, (c) => c.query('SELECT id FROM contacts WHERE id = $1', [ids.engineeringCompany]));
    expect(foreign.rowCount).toBe(0);
  });

  it('kann keine Daten in einen fremden Mandanten schreiben', async () => {
    const insert = asTenant(ids.energy, (c) =>
      c.query("INSERT INTO contacts (id, tenant_id, type, name, updated_at) VALUES (gen_random_uuid(), $1, 'person', 'X', now())", [
        ids.engineering,
      ]),
    );
    expect(await pgCode(insert)).toBe('42501'); // RLS WITH CHECK
    const update = await asTenant(ids.energy, (c) =>
      c.query("UPDATE contacts SET name = 'gehackt' WHERE id = $1", [ids.engineeringCompany]),
    );
    expect(update.rowCount).toBe(0);
    const remove = await asTenant(ids.energy, (c) => c.query('DELETE FROM contacts WHERE id = $1', [ids.engineeringCompany]));
    expect(remove.rowCount).toBe(0);
    const moved = asTenant(ids.energy, (c) =>
      c.query('UPDATE contacts SET tenant_id = $1 WHERE id = $2', [ids.engineering, ids.energyPerson]),
    );
    expect(await pgCode(moved)).toBe('42501');
  });

  it('verhindert Cross Tenant Referenzen per Fremdschlüssel', async () => {
    const reference = asTenant(ids.energy, (c) =>
      c.query('UPDATE contacts SET company_id = $1 WHERE id = $2', [ids.engineeringCompany, ids.energyPerson]),
    );
    expect(await pgCode(reference)).toBe('23503'); // foreign_key_violation
  });

  it('verhindert Cross Tenant Referenzen auch für die Eigentümerrolle', async () => {
    const prisma = ownerClient();
    try {
      const user = await prisma.user.findUniqueOrThrow({ where: { email: 'lea.graf@demo-energie.example' } });
      // Mitgliedschaft im Mandanten Energie mit Rolle aus Mandant Ingenieure
      const insert = prisma.$executeRaw`INSERT INTO memberships (id, tenant_id, user_id, role_id, updated_at)
        VALUES (gen_random_uuid(), ${ids.energy}::uuid, ${user.id}::uuid, ${ids.engineeringRole}::uuid, now())`;
      await expect(insert).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('darf geschützte Benutzerspalten nicht lesen und das Audit Log nicht verändern', async () => {
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('SELECT oidc_subject FROM users')))).toBe('42501');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query("UPDATE audit_events SET action = 'x'")))).toBe('42501');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('DELETE FROM audit_events')))).toBe('42501');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('SELECT * FROM sessions')))).toBe('42501');
  });

  it('setzt den Mandantenkontext bei wiederverwendeten Pool-Verbindungen zurück', async () => {
    // Pool mit genau einer Verbindung: alle Abfragen nutzen dieselbe Verbindung.
    const inside = await asTenant(ids.energy, (c) => c.query('SELECT count(*)::int AS n FROM contacts'));
    expect(inside.rows[0].n).toBeGreaterThan(0);
    const after = await appPool.query("SELECT current_setting('app.tenant_id', true) AS t, (SELECT count(*)::int FROM contacts) AS n");
    expect(after.rows[0]).toEqual({ t: '', n: 0 });
    const other = await asTenant(ids.engineering, (c) => c.query('SELECT DISTINCT tenant_id FROM contacts'));
    expect(other.rows.map((r) => r.tenant_id)).toEqual([ids.engineering]);
  });

  it('setzt den Kontext auch nach einem Fehler in der Transaktion zurück', async () => {
    await pgCode(asTenant(ids.energy, async (c) => c.query('SELECT 1/0')));
    const after = await appPool.query('SELECT count(*)::int AS n FROM contacts');
    expect(after.rows[0].n).toBe(0);
  });
});

describe('Projekte und Zeiterfassung (flowera_app)', () => {
  const insertEntry = (c: pg.PoolClient, tenantId: string, projectId: string, userId: string, minutes = 60) =>
    c.query(
      "INSERT INTO time_entries (id, tenant_id, project_id, user_id, date, minutes, description, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, current_date, $4, 'Test', now()) RETURNING id",
      [tenantId, projectId, userId, minutes],
    );

  it('sieht nur Projekte und Zeiten des eigenen Mandanten', async () => {
    for (const table of ['projects', 'time_entries']) {
      const { rows } = await asTenant(ids.energy, (c) => c.query(`SELECT DISTINCT tenant_id FROM ${table}`));
      expect(rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
      expect((await appPool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
    }
  });

  it('verhindert Kunden, Projekte und Personen aus fremden Mandanten', async () => {
    const customer = asTenant(ids.energy, (c) =>
      c.query('UPDATE projects SET customer_id = $1 WHERE id = $2', [ids.engineeringCompany, ids.energyProject]),
    );
    expect(await pgCode(customer)).toBe('23503');
    const project = asTenant(ids.energy, (c) => insertEntry(c, ids.energy, ids.engineeringProject, ids.energyMember));
    expect(await pgCode(project)).toBe('23503');
    // Person ohne Mitgliedschaft im Mandanten
    const person = asTenant(ids.energy, (c) => insertEntry(c, ids.energy, ids.energyProject, ids.engineeringMember));
    expect(await pgCode(person)).toBe('23503');
    const foreignTenant = asTenant(ids.energy, (c) => insertEntry(c, ids.engineering, ids.engineeringProject, ids.engineeringMember));
    expect(await pgCode(foreignTenant)).toBe('42501');
  });

  it('erzwingt Dauer, Vier Augen Prinzip und Unveränderlichkeit freigegebener Zeiten', async () => {
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, ids.energy, ids.energyProject, ids.energyMember, 0)))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, ids.energy, ids.energyProject, ids.energyMember, 1441)))).toBe('23514');
    const selfReview = asTenant(ids.energy, async (c) => {
      const { rows } = await insertEntry(c, ids.energy, ids.energyProject, ids.energyMember);
      await c.query("UPDATE time_entries SET status = 'approved', reviewed_by_id = user_id, reviewed_at = now() WHERE id = $1", [
        rows[0].id,
      ]);
    });
    expect(await pgCode(selfReview)).toBe('23514');
    const unreviewed = asTenant(ids.energy, (c) =>
      c.query("UPDATE time_entries SET status = 'approved' WHERE user_id = $1 AND status = 'submitted'", [ids.energyMember]),
    );
    expect(await pgCode(unreviewed)).toBe('23514');
    const approved = await asTenant(ids.energy, (c) => c.query("SELECT id FROM time_entries WHERE status = 'approved' LIMIT 1"));
    const id = approved.rows[0].id as string;
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('UPDATE time_entries SET minutes = 1 WHERE id = $1', [id])))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('DELETE FROM time_entries WHERE id = $1', [id])))).toBe('23514');
    // Auch die Eigentümerrolle kann freigegebene Zeiten nicht ändern.
    const prisma = ownerClient();
    try {
      await expect(prisma.timeEntry.update({ where: { id }, data: { minutes: 1 } })).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('prüft Projektlaufzeit und Nummernformat', async () => {
    const dates = asTenant(ids.energy, (c) =>
      c.query("UPDATE projects SET start_date = '2026-02-01', end_date = '2026-01-01' WHERE id = $1", [ids.energyProject]),
    );
    expect(await pgCode(dates)).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query("UPDATE projects SET number = ' x' WHERE id = $1", [ids.energyProject])))).toBe(
      '23514',
    );
  });
});

describe('Anlagen (flowera_app)', () => {
  const insertAsset = (c: pg.PoolClient, tenantId: string, number: string, parentId: string | null, extra = '') =>
    c.query(
      `INSERT INTO assets (tenant_id, number, name, type, parent_id, updated_at${extra ? ', latitude, longitude' : ''})
       VALUES ($1, $2, 'Test', 'other', $3, now()${extra}) RETURNING id`,
      [tenantId, number, parentId],
    );
  const assetId = (tenantId: string, number: string) =>
    asTenant(tenantId, (c) => c.query('SELECT id FROM assets WHERE number = $1', [number])).then((r) => r.rows[0]?.id as string);

  it('sieht nur Anlagen des eigenen Mandanten', async () => {
    const { rows } = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM assets'));
    expect(rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    expect((await appPool.query('SELECT count(*)::int AS n FROM assets')).rows[0].n).toBe(0);
    const foreign = asTenant(ids.energy, (c) => insertAsset(c, ids.engineering, 'X-1', null));
    expect(await pgCode(foreign)).toBe('42501');
  });

  it('verhindert übergeordnete Anlagen aus fremden Mandanten', async () => {
    const engineeringRoot = await asTenant(ids.engineering, (c) => insertAsset(c, ids.engineering, 'ING-1', null)).then(
      (r) => r.rows[0].id as string,
    );
    const cross = asTenant(ids.energy, (c) => insertAsset(c, ids.energy, 'X-2', engineeringRoot));
    expect(await pgCode(cross)).toBe('23503');
  });

  it('verhindert Zyklen und zu tiefe Hierarchien per Trigger, auch für die Eigentümerrolle', async () => {
    const root = await assetId(ids.energy, 'UW-01');
    const grandchild = await assetId(ids.energy, 'TS-101.T1');
    const cycle = asTenant(ids.energy, (c) => c.query('UPDATE assets SET parent_id = $1 WHERE id = $2', [grandchild, root]));
    expect(await pgCode(cycle)).toBe('23514');
    const self = asTenant(ids.energy, (c) => c.query('UPDATE assets SET parent_id = id WHERE id = $1', [root]));
    expect(await pgCode(self)).toBe('23514');
    // Kette mit 8 Ebenen ist erlaubt, die 9. Ebene nicht.
    const deep = asTenant(ids.energy, async (c) => {
      let parent: string | null = null;
      for (let level = 1; level <= 9; level++) {
        const res: pg.QueryResult = await insertAsset(c, ids.energy, `DEEP-${level}`, parent);
        parent = res.rows[0].id as string;
      }
    });
    expect(await pgCode(deep)).toBe('23514');
    const eight = asTenant(ids.energy, async (c) => {
      let parent: string | null = null;
      for (let level = 1; level <= 8; level++) {
        const res: pg.QueryResult = await insertAsset(c, ids.energy, `OK-${level}`, parent);
        parent = res.rows[0].id as string;
      }
    });
    expect(await pgCode(eight)).toBe('ok');
    const prisma = ownerClient();
    try {
      await expect(prisma.asset.update({ where: { id: root }, data: { parentId: grandchild } })).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('prüft Koordinaten und Nummernformat', async () => {
    expect(await pgCode(asTenant(ids.energy, (c) => insertAsset(c, ids.energy, 'GEO-1', null, ', 91, 7')))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertAsset(c, ids.energy, 'GEO-2', null, ', 46.9, NULL')))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertAsset(c, ids.energy, ' bad', null)))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertAsset(c, ids.energy, 'GEO-3', null, ', 46.9, 7.4')))).toBe('ok');
  });
});

describe('Instandhaltung (flowera_app)', () => {
  let seq = 1000;
  const insertOrder = (c: pg.PoolClient, tenantId: string, assetId: string, options: { assignee?: string; status?: string } = {}) =>
    c.query(
      `INSERT INTO maintenance_orders (tenant_id, sequence, title, type, asset_id, assignee_id, status, due_date, updated_at)
       VALUES ($1, $2, 'Test', 'inspection', $3, $4, $5, current_date, now()) RETURNING id`,
      [tenantId, ++seq, assetId, options.assignee ?? null, options.status ?? 'open'],
    );
  const firstAsset = (tenantId: string) =>
    asTenant(tenantId, (c) => c.query('SELECT id FROM assets ORDER BY number LIMIT 1')).then((r) => r.rows[0].id as string);

  it('sieht nur eigene Aufträge und verhindert fremde Anlagen und Personen', async () => {
    const { rows } = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM maintenance_orders'));
    expect(rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    expect((await appPool.query('SELECT count(*)::int AS n FROM maintenance_orders')).rows[0].n).toBe(0);
    const energyAsset = await firstAsset(ids.energy);
    const engineeringAsset = await asTenant(ids.engineering, (c) =>
      c.query("INSERT INTO assets (tenant_id, number, name, type, updated_at) VALUES ($1, 'ING-M', 'X', 'other', now()) RETURNING id", [
        ids.engineering,
      ]),
    ).then((r) => r.rows[0].id as string);
    expect(await pgCode(asTenant(ids.energy, (c) => insertOrder(c, ids.energy, engineeringAsset)))).toBe('23503');
    expect(await pgCode(asTenant(ids.energy, (c) => insertOrder(c, ids.energy, energyAsset, { assignee: ids.engineeringMember })))).toBe(
      '23503',
    );
    expect(await pgCode(asTenant(ids.energy, (c) => insertOrder(c, ids.engineering, engineeringAsset)))).toBe('42501');
  });

  it('erzwingt Anfangsstatus, Statusablauf und Abschlussangaben', async () => {
    const asset = await firstAsset(ids.energy);
    expect(await pgCode(asTenant(ids.energy, (c) => insertOrder(c, ids.energy, asset, { status: 'in_progress' })))).toBe('23514');
    const id = await asTenant(ids.energy, (c) => insertOrder(c, ids.energy, asset)).then((r) => r.rows[0].id as string);
    const update = (sql: string, params: unknown[] = []) => pgCode(asTenant(ids.energy, (c) => c.query(sql, [id, ...params])));
    // offen -> abgeschlossen ist nicht erlaubt
    expect(
      await update(
        "UPDATE maintenance_orders SET status = 'completed', completed_at = now(), completed_by_id = $2, result_note = 'x' WHERE id = $1",
        [ids.energyMember],
      ),
    ).toBe('23514');
    expect(await update("UPDATE maintenance_orders SET status = 'in_progress' WHERE id = $1")).toBe('ok');
    // Abschluss ohne Person oder Bemerkung
    expect(await update("UPDATE maintenance_orders SET status = 'completed', completed_at = now(), result_note = 'x' WHERE id = $1")).toBe(
      '23514',
    );
    expect(
      await update("UPDATE maintenance_orders SET status = 'completed', completed_at = now(), completed_by_id = $2 WHERE id = $1", [
        ids.energyMember,
      ]),
    ).toBe('23514');
    // Nur offene Aufträge sind löschbar
    expect(await update('DELETE FROM maintenance_orders WHERE id = $1')).toBe('23514');
    expect(
      await update(
        "UPDATE maintenance_orders SET status = 'completed', completed_at = now(), completed_by_id = $2, result_note = 'ok' WHERE id = $1",
        [ids.energyMember],
      ),
    ).toBe('ok');
    // Abgeschlossen: unveränderlich, auch für die Eigentümerrolle
    expect(await update("UPDATE maintenance_orders SET title = 'neu' WHERE id = $1")).toBe('23514');
    expect(await update('DELETE FROM maintenance_orders WHERE id = $1')).toBe('23514');
    const prisma = ownerClient();
    try {
      await expect(prisma.maintenanceOrder.update({ where: { id }, data: { title: 'neu' } })).rejects.toThrow();
      // Die Anlage eines Auftrags kann nicht gelöscht werden.
      await expect(prisma.asset.delete({ where: { id: asset } })).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });
});

describe('Wartungspläne (flowera_app)', () => {
  const insertPlan = (c: pg.PoolClient, tenantId: string, assetId: string, interval = 1) =>
    c.query(
      `INSERT INTO maintenance_plans (tenant_id, title, type, asset_id, interval_value, interval_unit, start_date, next_due_date, updated_at)
       VALUES ($1, 'Plan', 'inspection', $2, $3, 'month', current_date, current_date, now()) RETURNING id`,
      [tenantId, assetId, interval],
    );
  const insertPlanOrder = (c: pg.PoolClient, tenantId: string, assetId: string, planId: string, sequence: number) =>
    c.query(
      `INSERT INTO maintenance_orders (tenant_id, sequence, title, type, asset_id, plan_id, due_date, updated_at)
       VALUES ($1, $2, 'Aus Plan', 'inspection', $3, $4, current_date, now()) RETURNING id`,
      [tenantId, sequence, assetId, planId],
    );
  const firstAsset = (tenantId: string) =>
    asTenant(tenantId, (c) => c.query('SELECT id FROM assets ORDER BY number LIMIT 1')).then((r) => r.rows[0].id as string);

  it('trennt Pläne nach Mandant und prüft Intervall', async () => {
    const asset = await firstAsset(ids.energy);
    const { rows } = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM maintenance_plans'));
    expect(rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    expect((await appPool.query('SELECT count(*)::int AS n FROM maintenance_plans')).rows[0].n).toBe(0);
    expect(await pgCode(asTenant(ids.energy, (c) => insertPlan(c, ids.engineering, asset)))).toBe('42501');
    expect(await pgCode(asTenant(ids.energy, (c) => insertPlan(c, ids.energy, asset, 0)))).toBe('23514');
    // Plan eines anderen Mandanten kann nicht referenziert werden
    const engineeringAsset = await asTenant(ids.engineering, (c) =>
      c.query("INSERT INTO assets (tenant_id, number, name, type, updated_at) VALUES ($1, 'ING-PL', 'X', 'other', now()) RETURNING id", [
        ids.engineering,
      ]),
    ).then((r) => r.rows[0].id as string);
    const foreignPlan = await asTenant(ids.engineering, (c) => insertPlan(c, ids.engineering, engineeringAsset)).then(
      (r) => r.rows[0].id as string,
    );
    expect(await pgCode(asTenant(ids.energy, (c) => insertPlanOrder(c, ids.energy, asset, foreignPlan, 3001)))).toBe('23503');
  });

  it('erlaubt höchstens einen offenen Auftrag pro Plan und hält den Planbezug fest', async () => {
    const asset = await firstAsset(ids.energy);
    const plan = await asTenant(ids.energy, (c) => insertPlan(c, ids.energy, asset)).then((r) => r.rows[0].id as string);
    const order = await asTenant(ids.energy, (c) => insertPlanOrder(c, ids.energy, asset, plan, 3002)).then((r) => r.rows[0].id as string);
    expect(await pgCode(asTenant(ids.energy, (c) => insertPlanOrder(c, ids.energy, asset, plan, 3003)))).toBe('23505');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('UPDATE maintenance_orders SET plan_id = NULL WHERE id = $1', [order])))).toBe(
      '23514',
    );
    // Nach dem Abbruch ist ein neuer Auftrag erlaubt
    expect(
      await pgCode(
        asTenant(ids.energy, (c) =>
          c.query("UPDATE maintenance_orders SET status = 'cancelled', result_note = 'x' WHERE id = $1", [order]),
        ),
      ),
    ).toBe('ok');
    expect(await pgCode(asTenant(ids.energy, (c) => insertPlanOrder(c, ids.energy, asset, plan, 3004)))).toBe('ok');
    // Plan mit Aufträgen ist nicht löschbar
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('DELETE FROM maintenance_plans WHERE id = $1', [plan])))).toBe('23001');
  });
});

describe('Zeit auf Instandhaltungsaufträge (flowera_app)', () => {
  const insertEntry = (c: pg.PoolClient, target: { project?: string; order?: string }) =>
    c.query(
      `INSERT INTO time_entries (tenant_id, project_id, maintenance_order_id, user_id, date, minutes, description, updated_at)
       VALUES ($1, $2, $3, $4, current_date, 30, 'Test', now()) RETURNING id`,
      [ids.energy, target.project ?? null, target.order ?? null, ids.energyMember],
    );
  const insertOrder = (tenantId: string, sequence: number) =>
    asTenant(tenantId, async (c) => {
      const asset =
        (await c.query('SELECT id FROM assets ORDER BY number LIMIT 1')).rows[0]?.id ??
        (
          await c.query(
            "INSERT INTO assets (tenant_id, number, name, type, updated_at) VALUES ($1, 'ZT-1', 'X', 'other', now()) RETURNING id",
            [tenantId],
          )
        ).rows[0].id;
      return c.query(
        `INSERT INTO maintenance_orders (tenant_id, sequence, title, type, asset_id, due_date, updated_at)
         VALUES ($1, $2, 'Zeittest', 'corrective', $3, current_date, now()) RETURNING id`,
        [tenantId, sequence, asset],
      );
    }).then((r) => r.rows[0].id as string);

  it('verlangt genau ein Ziel und verhindert fremde Aufträge', async () => {
    const order = await insertOrder(ids.energy, 4001);
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, {})))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, { project: ids.energyProject, order })))).toBe('23514');
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, { order })))).toBe('ok');
    const foreignOrder = await insertOrder(ids.engineering, 4002);
    expect(await pgCode(asTenant(ids.energy, (c) => insertEntry(c, { order: foreignOrder })))).toBe('23503');
    // Ziel nachträglich entfernen ist ebenfalls verboten
    expect(
      await pgCode(
        asTenant(ids.energy, (c) =>
          c.query('UPDATE time_entries SET maintenance_order_id = NULL WHERE maintenance_order_id = $1', [order]),
        ),
      ),
    ).toBe('23514');
    // Auftrag mit gebuchter Zeit ist nicht löschbar
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('DELETE FROM maintenance_orders WHERE id = $1', [order])))).toBe('23001');
  });
});

describe('Aufgaben (flowera_app)', () => {
  const insertTask = (c: pg.PoolClient, tenantId: string, options: { assignee?: string; project?: string } = {}) =>
    c.query(`INSERT INTO tasks (tenant_id, title, assignee_id, project_id, updated_at) VALUES ($1, 'Test', $2, $3, now()) RETURNING id`, [
      tenantId,
      options.assignee ?? null,
      options.project ?? null,
    ]);

  it('sieht nur eigene Aufgaben und verhindert fremde Projekte und Personen', async () => {
    const { rows } = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM tasks'));
    expect(rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    expect((await appPool.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n).toBe(0);
    expect(await pgCode(asTenant(ids.energy, (c) => insertTask(c, ids.energy, { project: ids.engineeringProject })))).toBe('23503');
    expect(await pgCode(asTenant(ids.energy, (c) => insertTask(c, ids.energy, { assignee: ids.engineeringMember })))).toBe('23503');
    expect(await pgCode(asTenant(ids.energy, (c) => insertTask(c, ids.engineering)))).toBe('42501');
    expect(
      await pgCode(asTenant(ids.energy, (c) => insertTask(c, ids.energy, { project: ids.energyProject, assignee: ids.energyMember }))),
    ).toBe('ok');
  });

  it('verlangt für «erledigt» Zeitpunkt und Person', async () => {
    const id = await asTenant(ids.energy, (c) => insertTask(c, ids.energy)).then((r) => r.rows[0].id as string);
    const update = (sql: string, params: unknown[] = []) => pgCode(asTenant(ids.energy, (c) => c.query(sql, [id, ...params])));
    expect(await update("UPDATE tasks SET status = 'done' WHERE id = $1")).toBe('23514');
    expect(await update('UPDATE tasks SET completed_at = now(), completed_by_id = $2 WHERE id = $1', [ids.energyMember])).toBe('23514');
    expect(
      await update("UPDATE tasks SET status = 'done', completed_at = now(), completed_by_id = $2 WHERE id = $1", [ids.energyMember]),
    ).toBe('ok');
    expect(await update("UPDATE tasks SET title = '  ' WHERE id = $1")).toBe('23514');
  });
});

describe('Konfigurationsversionen und Dateien', () => {
  it('Versionen sind unveränderlich und für die Datenebene unsichtbar', async () => {
    const { rows } = await platformPool.query('SELECT count(*)::int AS n FROM tenant_config_versions');
    expect(rows[0].n).toBeGreaterThanOrEqual(2);
    expect(await pgCode(platformPool.query("UPDATE tenant_config_versions SET note = 'x'"))).toBe('42501');
    expect(await pgCode(platformPool.query('DELETE FROM tenant_config_versions'))).toBe('42501');
    expect(await pgCode(platformPool.query('DELETE FROM tenant_assets'))).toBe('42501');
    expect(await pgCode(asTenant(ids.energy, (c) => c.query('SELECT * FROM tenant_config_versions')))).toBe('42501');
  });

  it('Mitglieder sehen nur Dateien des eigenen Mandanten und können keine anlegen', async () => {
    const png = Buffer.from('89504e470d0a1a0a00', 'hex');
    const insert = (tenantId: string) =>
      platformPool.query(
        "INSERT INTO tenant_assets (tenant_id, kind, content_type, data, byte_size, sha256) VALUES ($1, 'logo', 'image/png', $2, $3, repeat('a', 64))",
        [tenantId, png, png.length],
      );
    await insert(ids.energy);
    await insert(ids.engineering);
    const visible = await asTenant(ids.energy, (c) => c.query('SELECT DISTINCT tenant_id FROM tenant_assets'));
    expect(visible.rows.map((r) => r.tenant_id)).toEqual([ids.energy]);
    const write = asTenant(ids.energy, (c) =>
      c.query(
        "INSERT INTO tenant_assets (tenant_id, kind, content_type, data, byte_size, sha256) VALUES ($1, 'logo', 'image/png', $2, 9, repeat('a', 64))",
        [ids.energy, png],
      ),
    );
    expect(await pgCode(write)).toBe('42501');
    // Grössenangabe muss zum Inhalt passen, nur erlaubte Typen
    const wrongSize = platformPool.query(
      "INSERT INTO tenant_assets (tenant_id, kind, content_type, data, byte_size, sha256) VALUES ($1, 'logo', 'image/svg+xml', $2, 1, repeat('a', 64))",
      [ids.energy, png],
    );
    expect(await pgCode(wrongSize)).toBe('23514');
  });
});

describe('Kontrollebene (flowera_platform)', () => {
  it('hat keinen Zugriff auf Fachdaten', async () => {
    for (const table of ['contacts', 'projects', 'time_entries', 'assets', 'maintenance_orders', 'maintenance_plans', 'tasks']) {
      expect(await pgCode(platformPool.query(`SELECT * FROM ${table}`))).toBe('42501');
    }
  });
  it('sieht keine mandanteninternen Audit Einträge', async () => {
    const prisma = ownerClient();
    await prisma.auditEvent.create({
      data: { scope: 'tenant', tenantId: ids.energy, action: 'contact.create', objectType: 'contact', result: 'success' },
    });
    await prisma.$disconnect();
    const { rows } = await platformPool.query('SELECT DISTINCT scope FROM audit_events');
    expect(rows.map((r) => r.scope)).toEqual(['platform']);
  });
});
