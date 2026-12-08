import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { todayInZurich } from '../src/common/dates.js';
import { E, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyTenantId: string;
let activeProjectId: string;
let faultOrderId: string;
let openOrderId: string;
let completedOrderId: string;
let assetId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  energyTenantId = energy.id;
  activeProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, status: 'active' } })).id;
  const order = (title: string) => prisma.maintenanceOrder.findFirstOrThrow({ where: { tenantId: energy.id, title } });
  const fault = await order('Störung Schutzrelais (Demo)');
  faultOrderId = fault.id;
  assetId = fault.assetId;
  openOrderId = (await order('Ölprobe Transformator T1 (Demo)')).id;
  completedOrderId = (await order('Reinigung PV-Module (Demo)')).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const day = (offset: number) => {
  const d = new Date(`${todayInZurich()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

describe('Zeit auf Instandhaltungsaufträge (ADR 0015)', () => {
  it('bucht Zeit auf einen Auftrag mit Freigabe und zeigt die Summen am Auftrag', async () => {
    const member = await login(app, USERS.energyMember);
    const admin = await login(app, USERS.energyAdmin);
    const created = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ maintenanceOrderId: faultOrderId, date: day(-1), minutes: 150, description: 'Relais geprüft und ersetzt' })
      .expect(201);
    expect(created.body.project).toBeNull();
    expect(created.body.maintenanceOrder).toMatchObject({ id: faultOrderId, title: 'Störung Schutzrelais (Demo)' });
    expect(created.body.maintenanceOrder.number).toMatch(/^IH-\d{6}$/);

    const filtered = await member.get(`${E}/time-entries`).query({ maintenanceOrderId: faultOrderId }).expect(200);
    expect(filtered.body.items.map((e: { id: string }) => e.id)).toEqual([created.body.id]);

    await member.post(`${E}/time-entries/${created.body.id}/submit`).set('Origin', ORIGIN).expect(200);
    let detail = await member.get(`${E}/maintenance-orders/${faultOrderId}`).expect(200);
    expect(detail.body.time).toEqual({ totalMinutes: 150, approvedMinutes: 0, entryCount: 1 });
    await admin.post(`${E}/time-entries/${created.body.id}/approve`).set('Origin', ORIGIN).expect(200);
    detail = await member.get(`${E}/maintenance-orders/${faultOrderId}`).expect(200);
    expect(detail.body.time).toEqual({ totalMinutes: 150, approvedMinutes: 150, entryCount: 1 });

    // Demodaten: abgeschlossener Auftrag mit freigegebener Zeit
    const completed = await member.get(`${E}/maintenance-orders/${completedOrderId}`).expect(200);
    expect(completed.body.time).toEqual({ totalMinutes: 390, approvedMinutes: 390, entryCount: 2 });

    const audit = await admin.get(`${E}/audit-events`).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(['time.create', 'time.submit', 'time.approve']),
    );
  });

  it('verlangt genau ein Ziel und prüft Auftrag, Status und Wechsel des Ziels', async () => {
    const member = await login(app, USERS.energyMember);
    const admin = await login(app, USERS.energyAdmin);
    const base = { date: day(-2), minutes: 30, description: 'Test' };
    const both = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ ...base, projectId: activeProjectId, maintenanceOrderId: faultOrderId })
      .expect(400);
    expect(both.body.fields).toEqual({ projectId: 'Projekt oder Auftrag wählen, nicht beides' });
    await member.post(`${E}/time-entries`).set('Origin', ORIGIN).send(base).expect(400);
    const unknown = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ ...base, maintenanceOrderId: '00000000-0000-4000-8000-000000000000' })
      .expect(422);
    expect(unknown.body.fields).toEqual({ maintenanceOrderId: 'Auftrag nicht gefunden' });

    // Abgeschlossene Aufträge bleiben buchbar (Nacherfassung), abgebrochene nicht.
    await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ ...base, maintenanceOrderId: completedOrderId })
      .expect(201);
    const extra = await admin
      .post(`${E}/maintenance-orders`)
      .set('Origin', ORIGIN)
      .send({ title: 'Abzubrechender Auftrag', assetId, type: 'corrective', dueDate: day(5) })
      .expect(201);
    const draft = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ ...base, maintenanceOrderId: extra.body.id })
      .expect(201);
    await admin
      .post(`${E}/maintenance-orders/${extra.body.id}/status`)
      .set('Origin', ORIGIN)
      .send({ status: 'cancelled', note: 'Nicht mehr nötig' })
      .expect(200);
    const cancelled = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ ...base, maintenanceOrderId: extra.body.id })
      .expect(422);
    expect(cancelled.body.fields).toEqual({ maintenanceOrderId: 'Auftrag ist abgebrochen' });
    await member.post(`${E}/time-entries/${draft.body.id}/submit`).set('Origin', ORIGIN).expect(422);

    // Ziel wechseln: Auftrag → Projekt
    const moved = await member
      .patch(`${E}/time-entries/${draft.body.id}`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId })
      .expect(200);
    expect(moved.body.maintenanceOrder).toBeNull();
    expect(moved.body.project.id).toBe(activeProjectId);
    await member.post(`${E}/time-entries/${draft.body.id}/submit`).set('Origin', ORIGIN).expect(200);
  });

  it('schützt Aufträge mit Zeit vor dem Löschen, exportiert Aufträge und beachtet die Modulsperre', async () => {
    const member = await login(app, USERS.energyMember);
    const admin = await login(app, USERS.energyAdmin);
    await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ maintenanceOrderId: openOrderId, date: day(-3), minutes: 45, description: 'Ölprobe entnommen' })
      .expect(201);
    const blocked = await admin.delete(`${E}/maintenance-orders/${openOrderId}`).set('Origin', ORIGIN).expect(409);
    expect(blocked.body.code).toBe('ORDER_HAS_TIME');

    const csv = await member
      .get(`${E}/time-entries/export`)
      .query({ from: day(-30), to: day(0) })
      .expect(200);
    const lines = csv.text
      .replace(String.fromCharCode(0xfeff), '')
      .trim()
      .split(String.fromCharCode(10))
      .map((l) => l.replace(String.fromCharCode(13), ''));
    expect(lines[0]).toBe(
      'Datum;Person;Projektnummer;Projekt;Auftragsnummer;Auftrag;Tätigkeit;Dauer (h:mm);Stunden;Status;Geprüft von;Geprüft am',
    );
    expect(lines.some((l) => /;;IH-\d{6};Ölprobe Transformator T1 \(Demo\);Ölprobe entnommen;0:45;/.test(l))).toBe(true);

    const studio = await login(app, USERS.studio);
    const toggle = (enabled: boolean) =>
      studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`).set('Origin', ORIGIN).send({ enabled }).expect(204);
    await toggle(false);
    try {
      const locked = await member
        .post(`${E}/time-entries`)
        .set('Origin', ORIGIN)
        .send({ maintenanceOrderId: faultOrderId, date: day(-4), minutes: 15, description: 'Gesperrt' })
        .expect(422);
      expect(locked.body.fields).toEqual({ maintenanceOrderId: 'Auftrag nicht gefunden' });
      // Bestehende Einträge bleiben lesbar.
      const mine = await member.get(`${E}/time-entries`).query({ maintenanceOrderId: openOrderId }).expect(200);
      expect(mine.body.items).toHaveLength(1);
    } finally {
      await toggle(true);
    }
  });
});
