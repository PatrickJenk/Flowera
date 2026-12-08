import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { occurrence } from '@flowera/contracts';
import { addDays, todayInZurich } from '../src/common/dates.js';
import { MaintenanceScheduler } from '../src/maintenance/maintenance-scheduler.js';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let pvId: string;
let switchgearId: string;
let foreignAssetId: string;
let marcoId: string;

const today = () => todayInZurich();
type PlanItem = { id: string; title: string; active: boolean; nextDueDate: string; openOrder: { number: string } | null };

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  pvId = (await prisma.asset.findFirstOrThrow({ where: { tenantId: energy.id, number: 'PV-01' } })).id;
  switchgearId = (await prisma.asset.findFirstOrThrow({ where: { tenantId: energy.id, number: 'UW-01.SA1' } })).id;
  foreignAssetId = (await prisma.asset.create({ data: { tenantId: engineering.id, number: 'ING-P', name: 'Fremd', type: 'other' } })).id;
  marcoId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.energyMember } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const planByTitle = async (agent: Awaited<ReturnType<typeof login>>, title: string): Promise<PlanItem> =>
  ((await agent.get(`${E}/maintenance-plans`).expect(200)).body.items as PlanItem[]).find((p) => p.title === title)!;

describe('Wartungspläne', () => {
  it('erzeugt fällige Aufträge einmal, mit Planbezug, Person und Audit', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const list = await viewer.get(`${E}/maintenance-plans`).expect(200);
    expect(list.body.total).toBe(4);
    // Aktive zuerst, nach nächster Fälligkeit
    expect(list.body.items.map((p: PlanItem) => [p.title, p.active])).toEqual([
      ['Ölprobe Transformator T1 (Demo)', true],
      ['Jahresinspektion Unterwerk (Demo)', true],
      ['Sichtkontrolle PV-Anlage (Demo)', true],
      ['Thermografie Schaltanlage (Demo)', false],
    ]);
    expect(list.body.items[2]).toMatchObject({ nextGenerationDate: addDays(today(), 18), openOrder: null });
    await viewer.post(`${E}/maintenance-plans/generate`).set('Origin', ORIGIN).expect(403);

    const member = await login(app, USERS.energyMember);
    const run = await member.post(`${E}/maintenance-plans/generate`).set('Origin', ORIGIN).expect(200);
    expect(run.body.created.map((o: { number: string; dueDate: string }) => [o.number, o.dueDate])).toEqual([
      ['IH-000005', addDays(today(), 10)],
      ['IH-000006', addDays(today(), 20)],
    ]);
    // Zweiter Durchlauf erzeugt nichts mehr
    expect((await member.post(`${E}/maintenance-plans/generate`).set('Origin', ORIGIN).expect(200)).body).toEqual({
      created: [],
      waiting: 0,
    });

    const order = (await member.get(`${E}/maintenance-orders`).query({ q: 'IH-6' }).expect(200)).body.items[0];
    expect(order).toMatchObject({ title: 'Jahresinspektion Unterwerk (Demo)', status: 'open', assignee: { userId: marcoId } });
    expect(order.plan.title).toBe('Jahresinspektion Unterwerk (Demo)');
    const oil = await planByTitle(member, 'Ölprobe Transformator T1 (Demo)');
    expect(oil).toMatchObject({ nextDueDate: occurrence(addDays(today(), 10), 6, 'month', 1), openOrder: { number: 'IH-000005' } });

    const prisma = ownerClient();
    try {
      const event = await prisma.auditEvent.findFirstOrThrow({ where: { objectId: order.id } });
      expect(event).toMatchObject({ action: 'maintenance.create', actorUserId: marcoId });
      expect(event.metadata).toMatchObject({ number: 'IH-000006', skippedDates: 0 });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('erzeugt auf Wunsch sofort, nie einen zweiten offenen Auftrag und danach den nächsten Termin', async () => {
    const member = await login(app, USERS.energyMember);
    const pv = await planByTitle(member, 'Sichtkontrolle PV-Anlage (Demo)');
    const generate = () => member.post(`${E}/maintenance-plans/${pv.id}/generate`).set('Origin', ORIGIN);
    const first = await generate().expect(200);
    expect(first.body.created[0].dueDate).toBe(addDays(today(), 25));
    expect((await generate().expect(409)).body.code).toBe('PLAN_ORDER_OPEN');

    const orderId = first.body.created[0].id as string;
    const status = (to: string, note?: string) =>
      member.post(`${E}/maintenance-orders/${orderId}/status`).set('Origin', ORIGIN).send({ status: to, note });
    await status('in_progress').expect(200);
    await status('completed', 'In Ordnung').expect(200);
    const second = await generate().expect(200);
    expect(second.body.created[0].dueDate).toBe(occurrence(addDays(today(), 25), 1, 'month', 1));

    const detail = await member.get(`${E}/maintenance-plans/${pv.id}`).expect(200);
    expect(detail.body.orders.map((o: { status: string }) => o.status)).toEqual(['open', 'completed']);

    const paused = await planByTitle(member, 'Thermografie Schaltanlage (Demo)');
    expect((await member.post(`${E}/maintenance-plans/${paused.id}/generate`).set('Origin', ORIGIN).expect(409)).body.code).toBe(
      'PLAN_INACTIVE',
    );
  });

  it('holt verpasste Termine nicht einzeln nach und rechnet bei geändertem Rhythmus neu', async () => {
    const member = await login(app, USERS.energyMember);
    const created = await member
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({
        title: 'Wöchentliche Kontrolle',
        type: 'inspection',
        assetId: switchgearId,
        intervalValue: 1,
        intervalUnit: 'week',
        startDate: addDays(today(), -30),
        leadDays: 0,
      })
      .expect(201);
    expect(created.body).toMatchObject({ nextDueDate: addDays(today(), -30), active: true, leadDays: 0 });
    const run = await member.post(`${E}/maintenance-plans/generate`).set('Origin', ORIGIN).expect(200);
    expect(run.body.created).toHaveLength(1);
    expect(run.body.created[0].dueDate).toBe(addDays(today(), -30));
    const plan = (await member.get(`${E}/maintenance-plans/${created.body.id}`).expect(200)).body;
    // Nächster Termin liegt heute oder später, im Wochenrhythmus ab Start
    expect(plan.nextDueDate >= today()).toBe(true);
    expect(plan.nextDueDate < addDays(today(), 7)).toBe(true);

    const prisma = ownerClient();
    try {
      const event = await prisma.auditEvent.findFirstOrThrow({ where: { objectId: run.body.created[0].id } });
      expect((event.metadata as { skippedDates: number }).skippedDates).toBe(4);
    } finally {
      await prisma.$disconnect();
    }

    // Neuer Rhythmus: nächste Fälligkeit nach dem letzten erzeugten Auftrag
    const updated = await member
      .patch(`${E}/maintenance-plans/${created.body.id}`)
      .set('Origin', ORIGIN)
      .send({ intervalValue: 2, intervalUnit: 'month' })
      .expect(200);
    expect(updated.body.nextDueDate).toBe(occurrence(addDays(today(), -30), 2, 'month', 1));
    const paused = await member
      .patch(`${E}/maintenance-plans/${created.body.id}`)
      .set('Origin', ORIGIN)
      .send({ active: false })
      .expect(200);
    expect(paused.body.active).toBe(false);
  });

  it('validiert, trennt Mandanten und schützt Pläne mit Aufträgen', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const base = { title: 'X', type: 'inspection', intervalValue: 1, intervalUnit: 'year', startDate: today() };
    const foreign = await admin
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: foreignAssetId })
      .expect(422);
    expect(foreign.body.fields).toEqual({ assetId: 'Anlage nicht gefunden' });
    const invalid = await admin
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: pvId, intervalValue: 0 })
      .expect(400);
    expect(invalid.body.fields.intervalValue).toBe('Mindestens 1');

    const member = await login(app, USERS.energyMember);
    const fresh = await member
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: pvId })
      .expect(201);
    await member.delete(`${E}/maintenance-plans/${fresh.body.id}`).set('Origin', ORIGIN).expect(403);
    await admin.delete(`${E}/maintenance-plans/${fresh.body.id}`).set('Origin', ORIGIN).expect(204);
    const used = await planByTitle(admin, 'Jahresinspektion Unterwerk (Demo)');
    expect((await admin.delete(`${E}/maintenance-plans/${used.id}`).set('Origin', ORIGIN).expect(409)).body.code).toBe('PLAN_HAS_ORDERS');

    // Anlage mit Plan (ohne Aufträge) ist geschützt
    const prisma = ownerClient();
    const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
    const lonely = await prisma.asset.create({ data: { tenantId: energy.id, number: 'TMP-1', name: 'Temporär', type: 'other' } });
    await prisma.$disconnect();
    await admin
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({ ...base, assetId: lonely.id, startDate: addDays(today(), 100) })
      .expect(201);
    expect((await admin.delete(`${E}/assets/${lonely.id}`).set('Origin', ORIGIN).expect(409)).body.code).toBe('ASSET_HAS_PLANS');

    // Anderer Mandant: Modul nicht aktiv, Pläne unsichtbar
    const ivo = await login(app, USERS.engineeringAdmin);
    expect((await ivo.get(`${I}/maintenance-plans`).expect(403)).body.code).toBe('MODULE_DISABLED');
    await ivo.get(`${E}/maintenance-plans/${used.id}`).expect(403);
  });

  it('Hintergrundjob erzeugt nur für Mandanten mit aktivem Modul', async () => {
    const member = await login(app, USERS.energyMember);
    const before = (await member.get(`${E}/maintenance-orders`).expect(200)).body.total as number;
    // Plan, der heute fällig ist
    await member
      .post(`${E}/maintenance-plans`)
      .set('Origin', ORIGIN)
      .send({
        title: 'Heute fällig',
        type: 'preventive',
        assetId: pvId,
        intervalValue: 1,
        intervalUnit: 'year',
        startDate: today(),
        leadDays: 0,
      })
      .expect(201);
    const created = await app.get(MaintenanceScheduler).runOnce();
    expect(created).toBe(1);
    expect((await member.get(`${E}/maintenance-orders`).expect(200)).body.total).toBe(before + 1);
    const prisma = ownerClient();
    try {
      const order = await prisma.maintenanceOrder.findFirstOrThrow({ where: { title: 'Heute fällig' } });
      const event = await prisma.auditEvent.findFirstOrThrow({ where: { objectId: order.id } });
      // Automatischer Vorgang: ohne Person
      expect(event.actorUserId).toBeNull();
      expect(event.requestId).toMatch(/^scheduler-/);
    } finally {
      await prisma.$disconnect();
    }
    expect(await app.get(MaintenanceScheduler).runOnce()).toBe(0);
  });
});
