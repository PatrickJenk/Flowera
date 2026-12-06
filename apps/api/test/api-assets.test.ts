import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyTenantId: string;
let engineeringAssetId: string;
const byNumber = new Map<string, string>();

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  energyTenantId = energy.id;
  for (const a of await prisma.asset.findMany({ where: { tenantId: energy.id } })) byNumber.set(a.number, a.id);
  // Anlage im fremden Mandanten, direkt angelegt (Modul ist dort nicht aktiv).
  engineeringAssetId = (await prisma.asset.create({ data: { tenantId: engineering.id, number: 'ING-1', name: 'Fremd', type: 'other' } }))
    .id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const id = (number: string) => byNumber.get(number)!;

describe('Anlagenregister (F10)', () => {
  it('liefert Baum in Hierarchiereihenfolge und Detail mit Pfad', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const tree = await viewer.get(`${E}/assets/tree`).expect(200);
    expect(tree.body.truncated).toBe(false);
    expect(tree.body.nodes.map((n: { number: string; depth: number }) => `${n.depth}:${n.number}`)).toEqual([
      '0:PV-01',
      '0:UW-01',
      '1:TS-101',
      '2:KA-2001',
      '2:TS-101.T1',
      '1:TS-102',
      '1:UW-01.SA1',
    ]);
    const detail = await viewer.get(`${E}/assets/${id('TS-101.T1')}`).expect(200);
    expect(detail.body.ancestors.map((a: { number: string }) => a.number)).toEqual(['UW-01', 'TS-101']);
    expect(detail.body.parent.number).toBe('TS-101');
    const station = await viewer.get(`${E}/assets/${id('TS-101')}`).expect(200);
    expect(station.body).toMatchObject({ latitude: 46.951, longitude: 7.442, childCount: 2 });
    expect(station.body.children.map((c: { number: string }) => c.number)).toEqual(['KA-2001', 'TS-101.T1']);
    const roots = await viewer.get(`${E}/assets`).query({ parent: 'root' }).expect(200);
    expect(roots.body.items.map((a: { number: string }) => a.number)).toEqual(['PV-01', 'UW-01']);
    const search = await viewer.get(`${E}/assets`).query({ q: 'trafo', type: 'transformer_station' }).expect(200);
    expect(search.body.total).toBe(2);
  });

  it('erfasst, bearbeitet und hängt Anlagen um, mit Audit', async () => {
    const member = await login(app, USERS.energyMember);
    const created = await member
      .post(`${E}/assets`)
      .set('Origin', ORIGIN)
      .send({
        number: 'TS-102.T1',
        name: 'Transformator T1',
        type: 'transformer',
        parentId: id('TS-101'),
        latitude: '46,95',
        longitude: '7,44',
      })
      .expect(201);
    expect(created.body).toMatchObject({ status: 'in_operation', latitude: 46.95, longitude: 7.44, parent: { number: 'TS-101' } });
    const moved = await member
      .patch(`${E}/assets/${created.body.id}`)
      .set('Origin', ORIGIN)
      .send({ parentId: id('TS-102'), commissionedOn: '2026-03-01', serialNumber: 'SN-1' })
      .expect(200);
    expect(moved.body).toMatchObject({ parent: { number: 'TS-102' }, commissionedOn: '2026-03-01', serialNumber: 'SN-1' });
    const root = await member.patch(`${E}/assets/${created.body.id}`).set('Origin', ORIGIN).send({ parentId: null }).expect(200);
    expect(root.body.parent).toBeNull();
    const admin = await login(app, USERS.energyAdmin);
    const audit = await admin.get(`${E}/audit-events`).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toEqual(expect.arrayContaining(['asset.create', 'asset.update']));
    const prisma = ownerClient();
    try {
      const events = await prisma.auditEvent.findMany({
        where: { action: 'asset.update', objectId: created.body.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(events[0]!.metadata).toMatchObject({ parentFrom: id('TS-101'), parentTo: id('TS-102') });
    } finally {
      await prisma.$disconnect();
    }
    await admin.delete(`${E}/assets/${created.body.id}`).set('Origin', ORIGIN).expect(204);
  });

  it('lehnt Zyklen, fremde und unbekannte übergeordnete Anlagen ab', async () => {
    const member = await login(app, USERS.energyMember);
    const cycle = await member
      .patch(`${E}/assets/${id('UW-01')}`)
      .set('Origin', ORIGIN)
      .send({ parentId: id('TS-101.T1') })
      .expect(422);
    expect(cycle.body.fields).toEqual({ parentId: 'Zyklische Zuordnung' });
    const self = await member
      .patch(`${E}/assets/${id('UW-01')}`)
      .set('Origin', ORIGIN)
      .send({ parentId: id('UW-01') })
      .expect(422);
    expect(self.body.fields).toEqual({ parentId: 'Zyklische Zuordnung' });
    const foreign = await member
      .post(`${E}/assets`)
      .set('Origin', ORIGIN)
      .send({ number: 'X-1', name: 'X', type: 'other', parentId: engineeringAssetId })
      .expect(422);
    expect(foreign.body.fields).toEqual({ parentId: 'Anlage nicht gefunden' });
    await member.get(`${E}/assets/${engineeringAssetId}`).expect(404);
  });

  it('begrenzt die Hierarchie auf 8 Ebenen, auch beim Umhängen ganzer Teilbäume', async () => {
    const admin = await login(app, USERS.energyAdmin);
    let parentId: string | null = null;
    const chain: string[] = [];
    for (let level = 1; level <= 8; level++) {
      const res: { body: { id: string } } = await admin
        .post(`${E}/assets`)
        .set('Origin', ORIGIN)
        .send({ number: `D-${level}`, name: `Ebene ${level}`, type: 'other', parentId })
        .expect(201);
      parentId = res.body.id;
      chain.push(parentId);
    }
    const tooDeep = await admin
      .post(`${E}/assets`)
      .set('Origin', ORIGIN)
      .send({ number: 'D-9', name: 'Zu tief', type: 'other', parentId })
      .expect(422);
    expect(tooDeep.body.fields).toEqual({ parentId: 'Hierarchie zu tief' });
    // UW-01 hat 3 Ebenen; unter Ebene 6 wären es 9.
    const subtree = await admin
      .patch(`${E}/assets/${id('UW-01')}`)
      .set('Origin', ORIGIN)
      .send({ parentId: chain[5] })
      .expect(422);
    expect(subtree.body.fields).toEqual({ parentId: 'Hierarchie zu tief' });
    await admin
      .patch(`${E}/assets/${id('UW-01')}`)
      .set('Origin', ORIGIN)
      .send({ parentId: chain[4] })
      .expect(200);
    await admin
      .patch(`${E}/assets/${id('UW-01')}`)
      .set('Origin', ORIGIN)
      .send({ parentId: null })
      .expect(200);
    for (const assetId of chain.reverse()) await admin.delete(`${E}/assets/${assetId}`).set('Origin', ORIGIN).expect(204);
  });

  it('validiert Nummer, Koordinaten und schützt Anlagen mit Unteranlagen', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const duplicate = await admin.post(`${E}/assets`).set('Origin', ORIGIN).send({ number: 'UW-01', name: 'X', type: 'other' }).expect(409);
    expect(duplicate.body.code).toBe('ASSET_NUMBER_TAKEN');
    const coords = await admin
      .post(`${E}/assets`)
      .set('Origin', ORIGIN)
      .send({ number: 'GEO-1', name: 'X', type: 'other', latitude: 95, longitude: 7 })
      .expect(400);
    expect(coords.body.fields.latitude).toBeDefined();
    const half = await admin
      .post(`${E}/assets`)
      .set('Origin', ORIGIN)
      .send({ number: 'GEO-2', name: 'X', type: 'other', latitude: 46.9 })
      .expect(400);
    expect(half.body.fields.longitude).toBe('Breite und Länge gemeinsam angeben');
    await admin.post(`${E}/assets`).set('Origin', ORIGIN).send({ number: ' ', name: 'X', type: 'other' }).expect(400);
    const blocked = await admin
      .delete(`${E}/assets/${id('TS-101')}`)
      .set('Origin', ORIGIN)
      .expect(409);
    expect(blocked.body.code).toBe('ASSET_HAS_CHILDREN');
  });

  it('setzt Rollen und Modulaktivierung serverseitig durch', async () => {
    const viewer = await login(app, USERS.energyViewer);
    await viewer.post(`${E}/assets`).set('Origin', ORIGIN).send({ number: 'V-1', name: 'X', type: 'other' }).expect(403);
    const member = await login(app, USERS.energyMember);
    await member
      .delete(`${E}/assets/${id('KA-2001')}`)
      .set('Origin', ORIGIN)
      .expect(403);
    // Im Ingenieur-Mandanten ist das Modul nicht aktiv.
    const ivo = await login(app, USERS.engineeringAdmin);
    expect((await ivo.get(`${I}/assets`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const studio = await login(app, USERS.studio);
    await studio
      .put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`)
      .set('Origin', ORIGIN)
      .send({ enabled: false })
      .expect(204);
    await studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/assets`).set('Origin', ORIGIN).send({ enabled: false }).expect(204);
    expect((await member.get(`${E}/assets/tree`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const context = await member.get(`${E}/context`).expect(200);
    expect(JSON.stringify(context.body)).not.toContain('anlagen');
    await studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/assets`).set('Origin', ORIGIN).send({ enabled: true }).expect(204);
    await studio
      .put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`)
      .set('Origin', ORIGIN)
      .send({ enabled: true })
      .expect(204);
    await member.get(`${E}/assets/tree`).expect(200);
  });
});
