import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, todayInZurich } from '../src/common/dates.js';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyTenantId: string;
let transformerId: string;
let pvId: string;
let foreignAssetId: string;
let marcoId: string;
let ivoId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  energyTenantId = energy.id;
  transformerId = (await prisma.asset.findFirstOrThrow({ where: { tenantId: energy.id, number: 'TS-101.T1' } })).id;
  pvId = (await prisma.asset.findFirstOrThrow({ where: { tenantId: energy.id, number: 'PV-01' } })).id;
  foreignAssetId = (await prisma.asset.create({ data: { tenantId: engineering.id, number: 'ING-1', name: 'Fremd', type: 'other' } })).id;
  marcoId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.energyMember } })).id;
  ivoId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.engineeringAdmin } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const today = () => todayInZurich();

describe('Instandhaltung (F11)', () => {
  it('listet Demoaufträge mit Überfällig-Kennzeichen und Filtern', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const all = await viewer.get(`${E}/maintenance-orders`).expect(200);
    expect(all.body.total).toBe(4);
    expect(all.body.items[0]).toMatchObject({ number: 'IH-000004', status: 'completed', overdue: false });
    const overdue = await viewer.get(`${E}/maintenance-orders`).query({ overdue: 'true' }).expect(200);
    expect(overdue.body.items.map((o: { title: string; overdue: boolean }) => [o.title, o.overdue])).toEqual([
      ['Jahresinspektion Trafostation (Demo)', true],
    ]);
    const active = await viewer.get(`${E}/maintenance-orders`).query({ status: 'active', sort: 'priority' }).expect(200);
    expect(active.body.items.map((o: { priority: string }) => o.priority)).toEqual(['urgent', 'normal', 'normal']);
    const byNumber = await viewer.get(`${E}/maintenance-orders`).query({ q: 'IH-2' }).expect(200);
    expect(byNumber.body.items.map((o: { number: string }) => o.number)).toEqual(['IH-000002']);
    const byAsset = await viewer.get(`${E}/maintenance-orders`).query({ assetId: pvId }).expect(200);
    expect(byAsset.body.items[0]).toMatchObject({ resultNote: 'Module gereinigt, keine Schäden festgestellt.' });
    expect(byAsset.body.items[0].completedBy.displayName).toBe('Marco Brunner (Demo)');
    const dashboard = await viewer.get(`${E}/dashboard`).expect(200);
    expect(dashboard.body).toMatchObject({ openMaintenanceCount: 3, overdueMaintenanceCount: 1 });
  });

  it('erfasst Aufträge mit fortlaufender Nummer und durchläuft den Statusablauf mit Audit', async () => {
    const member = await login(app, USERS.energyMember);
    const created = await member
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ title: 'Thermografie', type: 'inspection', assetId: transformerId, assigneeId: marcoId, dueDate: addDays(today(), 7) })
      .expect(201);
    expect(created.body).toMatchObject({ number: 'IH-000005', status: 'open', priority: 'normal', overdue: false });
    expect(created.body.asset.number).toBe('TS-101.T1');
    const id = created.body.id as string;
    const status = (to: string, note?: string) =>
      member.post(`${E}/maintenance-orders/${id}/status`).set('Origin', ORIGIN).send({ status: to, note });

    expect((await status('completed', 'zu früh').expect(409)).body.code).toBe('MAINTENANCE_TRANSITION_INVALID');
    expect((await status('open').expect(409)).body.code).toBe('MAINTENANCE_STATUS_UNCHANGED');
    await status('in_progress').expect(200);
    const missingNote = await status('completed').expect(400);
    expect(missingNote.body.fields.note).toBe('Bitte Ergebnis oder Begründung angeben');
    const done = await status('completed', 'Keine Auffälligkeiten').expect(200);
    expect(done.body).toMatchObject({ status: 'completed', resultNote: 'Keine Auffälligkeiten', completedBy: { userId: marcoId } });
    expect(done.body.completedAt).toBeTruthy();

    // Abgeschlossen: keine Änderungen mehr
    expect((await member.patch(`${E}/maintenance-orders/${id}`).set('Origin', ORIGIN).send({ title: 'X' }).expect(409)).body.code).toBe(
      'MAINTENANCE_FINAL',
    );
    expect((await status('cancelled', 'x').expect(409)).body.code).toBe('MAINTENANCE_FINAL');

    const prisma = ownerClient();
    try {
      const events = await prisma.auditEvent.findMany({ where: { objectId: id }, orderBy: { createdAt: 'asc' } });
      expect(events.map((e) => e.action)).toEqual(['maintenance.create', 'maintenance.status', 'maintenance.status']);
      expect(events.slice(1).map((e) => e.metadata)).toEqual([
        { from: 'open', to: 'in_progress' },
        { from: 'in_progress', to: 'completed' },
      ]);
    } finally {
      await prisma.$disconnect();
    }
  });

  it('lehnt fremde Anlagen und Personen ab und kennt fremde Aufträge nicht', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const base = { title: 'X', type: 'fault', dueDate: today() };
    const foreignAsset = await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: foreignAssetId })
      .expect(422);
    expect(foreignAsset.body.fields).toEqual({ assetId: 'Anlage nicht gefunden' });
    const foreignPerson = await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: pvId, assigneeId: ivoId })
      .expect(422);
    expect(foreignPerson.body.fields).toEqual({ assigneeId: 'Person ist kein aktives Mitglied' });
    await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: pvId, status: 'completed' })
      .expect(400);
    await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: pvId, dueDate: '2026-02-30' })
      .expect(400);

    const prisma = ownerClient();
    const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
    const foreignOrder = await prisma.maintenanceOrder.create({
      data: { tenantId: engineering.id, sequence: 1, title: 'Fremd', type: 'inspection', assetId: foreignAssetId, dueDate: new Date() },
    });
    await prisma.$disconnect();
    await admin.get(`${E}/maintenance-orders/${foreignOrder.id}`).expect(404);
    await admin.post(`${E}/maintenance-orders/${foreignOrder.id}/status`).set('Origin', ORIGIN).send({ status: 'planned' }).expect(404);
  });

  it('löscht nur offene Aufträge und schützt Anlagen mit Aufträgen', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const created = await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ title: 'Wird gelöscht', type: 'corrective', assetId: transformerId, dueDate: today(), status: 'planned' })
      .expect(201);
    expect((await admin.delete(`${E}/maintenance-orders/${created.body.id}`).set('Origin', ORIGIN).expect(409)).body.code).toBe(
      'MAINTENANCE_NOT_DELETABLE',
    );
    await admin.post(`${E}/maintenance-orders/${created.body.id}/status`).set('Origin', ORIGIN).send({ status: 'open' }).expect(200);
    await admin.delete(`${E}/maintenance-orders/${created.body.id}`).set('Origin', ORIGIN).expect(204);
    // PV-01 hat keine Unteranlagen, aber einen abgeschlossenen Auftrag.
    expect((await admin.delete(`${E}/assets/${pvId}`).set('Origin', ORIGIN).expect(409)).body.code).toBe('ASSET_HAS_ORDERS');
  });

  it('setzt Rollen und Modulaktivierung serverseitig durch', async () => {
    const viewer = await login(app, USERS.energyViewer);
    await viewer
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ title: 'X', type: 'fault', assetId: pvId, dueDate: today() })
      .expect(403);
    const member = await login(app, USERS.energyMember);
    const order = (await member.get(`${E}/maintenance-orders`).query({ status: 'open' }).expect(200)).body.items[0];
    await member.delete(`${E}/maintenance-orders/${order.id}`).set('Origin', ORIGIN).expect(403);
    const mine = await member.get(`${E}/maintenance-orders`).query({ assignee: 'me' }).expect(200);
    expect(mine.body.items.every((o: { assignee: { userId: string } }) => o.assignee.userId === marcoId)).toBe(true);
    const ivo = await login(app, USERS.engineeringAdmin);
    expect((await ivo.get(`${I}/maintenance-orders`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const studio = await login(app, USERS.studio);
    await studio
      .put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`)
      .set('Origin', ORIGIN)
      .send({ enabled: false })
      .expect(204);
    expect((await member.get(`${E}/maintenance-orders`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const dashboard = await member.get(`${E}/dashboard`).expect(200);
    expect(dashboard.body.openMaintenanceCount).toBeNull();
    await studio
      .put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`)
      .set('Origin', ORIGIN)
      .send({ enabled: true })
      .expect(204);
  });
});
