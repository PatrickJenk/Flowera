import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { todayInZurich } from '../src/common/dates.js';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyCustomerId: string;
let engineeringCustomerId: string;
let activeProjectId: string;
let completedProjectId: string;
let engineeringProjectId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  energyCustomerId = (await prisma.contact.findFirstOrThrow({ where: { tenantId: energy.id, type: 'company' } })).id;
  engineeringCustomerId = (await prisma.contact.findFirstOrThrow({ where: { tenantId: engineering.id, type: 'company' } })).id;
  activeProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, status: 'active' } })).id;
  completedProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, status: 'completed' } })).id;
  engineeringProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: engineering.id } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const today = () => todayInZurich();

describe('Projekte (F08)', () => {
  it('erstellt, bearbeitet und sucht Projekte mit Kunde aus dem eigenen Mandanten', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const created = await admin
      .post(`${E}/projects`)
      .set('Origin', ORIGIN)
      .send({ number: 'P-TEST-1', name: 'Netzverstärkung Test', customerId: energyCustomerId, startDate: '2026-01-05' })
      .expect(201);
    expect(created.body).toMatchObject({ number: 'P-TEST-1', status: 'planned', startDate: '2026-01-05', endDate: null });
    expect(created.body.customer.id).toBe(energyCustomerId);
    const updated = await admin
      .patch(`${E}/projects/${created.body.id}`)
      .set('Origin', ORIGIN)
      .send({ status: 'active', endDate: '2026-12-31' })
      .expect(200);
    expect(updated.body).toMatchObject({ status: 'active', endDate: '2026-12-31' });
    const found = await admin.get(`${E}/projects`).query({ q: 'netzverstärkung' }).expect(200);
    expect(found.body.items.map((p: { id: string }) => p.id)).toEqual([created.body.id]);
    const audit = await admin.get(`${E}/audit-events`).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toEqual(expect.arrayContaining(['project.create', 'project.update']));
  });

  it('lehnt Kunden aus fremden Mandanten, doppelte Nummern und falsche Laufzeit ab', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const foreign = await admin
      .post(`${E}/projects`)
      .set('Origin', ORIGIN)
      .send({ number: 'P-TEST-2', name: 'X', customerId: engineeringCustomerId })
      .expect(422);
    expect(foreign.body.fields).toEqual({ customerId: 'Kunde nicht gefunden' });
    const duplicate = await admin.post(`${E}/projects`).set('Origin', ORIGIN).send({ number: 'P-2026-001', name: 'X' }).expect(409);
    expect(duplicate.body.code).toBe('PROJECT_NUMBER_TAKEN');
    // Gleiche Nummer im anderen Mandanten ist erlaubt (eindeutig pro Mandant).
    const ivo = await login(app, USERS.engineeringAdmin);
    await ivo.post(`${I}/projects`).set('Origin', ORIGIN).send({ number: 'P-2026-001', name: 'Eigenes Projekt' }).expect(201);
    // Laufzeit wird auch gegen gespeicherte Werte geprüft.
    const p = await admin
      .post(`${E}/projects`)
      .set('Origin', ORIGIN)
      .send({ number: 'P-TEST-3', name: 'X', startDate: '2026-06-01' })
      .expect(201);
    await admin.patch(`${E}/projects/${p.body.id}`).set('Origin', ORIGIN).send({ endDate: '2026-05-01' }).expect(422);
    await admin
      .post(`${E}/projects`)
      .set('Origin', ORIGIN)
      .send({ number: 'P-TEST-4', name: 'X', startDate: '2026-06-01', endDate: '2026-05-01' })
      .expect(400);
  });

  it('verweigert fremde Projekte und schützt Projekte mit Zeiteinträgen', async () => {
    const admin = await login(app, USERS.energyAdmin);
    await admin.get(`${E}/projects/${engineeringProjectId}`).expect(404);
    await admin.get(`${I}/projects`).expect(403);
    const detail = await admin.get(`${E}/projects/${activeProjectId}`).expect(200);
    expect(detail.body.time.entryCount).toBeGreaterThan(0);
    const del = await admin.delete(`${E}/projects/${activeProjectId}`).set('Origin', ORIGIN).expect(409);
    expect(del.body.code).toBe('PROJECT_IN_USE');
    // Offene Einreichungen verhindern den Abschluss.
    const close = await admin.patch(`${E}/projects/${activeProjectId}`).set('Origin', ORIGIN).send({ status: 'completed' }).expect(409);
    expect(close.body.code).toBe('PROJECT_OPEN_TIME');
    // Kunde eines Projekts kann nicht gelöscht werden.
    const contact = await admin.delete(`${E}/contacts/${energyCustomerId}`).set('Origin', ORIGIN).expect(409);
    expect(contact.body.code).toBe('CONTACT_IN_USE');
  });

  it('setzt Rollenrechte durch', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const list = await viewer.get(`${E}/projects`).expect(200);
    expect(list.body.total).toBeGreaterThan(0);
    // Ohne Recht auf Zeiten keine Zeitsumme im Detail
    expect((await viewer.get(`${E}/projects/${activeProjectId}`).expect(200)).body.time).toBeNull();
    await viewer.post(`${E}/projects`).set('Origin', ORIGIN).send({ number: 'V-1', name: 'X' }).expect(403);
    await viewer.get(`${E}/time-entries`).expect(403);
    const member = await login(app, USERS.energyMember);
    await member.delete(`${E}/projects/${completedProjectId}`).set('Origin', ORIGIN).expect(403);
  });
});

describe('Zeiterfassung (F09)', () => {
  it('erfasst eigene Zeit und validiert Projekt, Datum und Tageslimit', async () => {
    const member = await login(app, USERS.energyMember);
    const entry = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: today(), minutes: 120, description: 'Inbetriebnahme' })
      .expect(201);
    expect(entry.body).toMatchObject({ status: 'draft', minutes: 120, date: today(), project: { id: activeProjectId } });
    const mine = await member.get(`${E}/time-entries`).query({ from: today(), to: today() }).expect(200);
    expect(mine.body.totalMinutes).toBeGreaterThanOrEqual(120);

    const closed = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: completedProjectId, date: today(), minutes: 30, description: 'X' })
      .expect(422);
    expect(closed.body.fields.projectId).toBeDefined();
    const foreign = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: engineeringProjectId, date: today(), minutes: 30, description: 'X' })
      .expect(422);
    expect(foreign.body.fields).toEqual({ projectId: 'Projekt nicht gefunden' });
    await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: '2999-01-01', minutes: 30, description: 'X' })
      .expect(422);
    const limit = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: today(), minutes: 1440, description: 'Zu viel' })
      .expect(422);
    expect(limit.body.fields).toEqual({ minutes: 'Tageslimit überschritten' });
  });

  it('Tageslimit hält auch bei parallelen Buchungen', async () => {
    const member = await login(app, USERS.energyMember);
    const date = '2026-01-15';
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        member
          .post(`${E}/time-entries`)
          .set('Origin', ORIGIN)
          .send({ projectId: activeProjectId, date, minutes: 600, description: 'Parallel' }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 422)).toHaveLength(2);
  });

  it('Einreichen, Zurückweisen, Korrigieren und Freigeben nach dem Vier Augen Prinzip', async () => {
    const member = await login(app, USERS.energyMember);
    const admin = await login(app, USERS.energyAdmin);
    const { body: entry } = await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: '2026-02-02', minutes: 60, description: 'Rapport' })
      .expect(201);
    // Freigabe nur für eingereichte Einträge
    expect((await admin.post(`${E}/time-entries/${entry.id}/approve`).set('Origin', ORIGIN).expect(409)).body.code).toBe(
      'TIME_ENTRY_NOT_SUBMITTED',
    );
    await member.post(`${E}/time-entries/${entry.id}/submit`).set('Origin', ORIGIN).expect(200);
    // Eingereicht: nicht mehr änderbar
    expect((await member.patch(`${E}/time-entries/${entry.id}`).set('Origin', ORIGIN).send({ minutes: 30 }).expect(409)).body.code).toBe(
      'TIME_ENTRY_LOCKED',
    );
    // Mitarbeitende dürfen nicht freigeben
    await member.post(`${E}/time-entries/${entry.id}/approve`).set('Origin', ORIGIN).expect(403);
    await admin.post(`${E}/time-entries/${entry.id}/reject`).set('Origin', ORIGIN).send({ reason: '' }).expect(400);
    const rejected = await admin
      .post(`${E}/time-entries/${entry.id}/reject`)
      .set('Origin', ORIGIN)
      .send({ reason: 'Bitte Tätigkeit präzisieren' })
      .expect(200);
    expect(rejected.body).toMatchObject({ status: 'rejected', rejectReason: 'Bitte Tätigkeit präzisieren' });
    expect(rejected.body.reviewedBy.displayName).toContain('Anna Keller');
    const corrected = await member
      .patch(`${E}/time-entries/${entry.id}`)
      .set('Origin', ORIGIN)
      .send({ description: 'Rapport Schaltanlage Feld 3' })
      .expect(200);
    expect(corrected.body).toMatchObject({ status: 'draft', reviewedBy: null, rejectReason: null });
    await member.post(`${E}/time-entries/${entry.id}/submit`).set('Origin', ORIGIN).expect(200);
    const approved = await admin.post(`${E}/time-entries/${entry.id}/approve`).set('Origin', ORIGIN).expect(200);
    expect(approved.body.status).toBe('approved');
    await member.delete(`${E}/time-entries/${entry.id}`).set('Origin', ORIGIN).expect(409);
    const audit = await admin.get(`${E}/audit-events`).query({ pageSize: 50 }).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(['time.create', 'time.submit', 'time.reject', 'time.update', 'time.approve']),
    );
  });

  it('verhindert Selbstfreigabe und schützt fremde Einträge', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const member = await login(app, USERS.energyMember);
    const { body: own } = await admin
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: '2026-02-03', minutes: 45, description: 'Projektleitung' })
      .expect(201);
    await admin.post(`${E}/time-entries/${own.id}/submit`).set('Origin', ORIGIN).expect(200);
    const self = await admin.post(`${E}/time-entries/${own.id}/approve`).set('Origin', ORIGIN).expect(403);
    expect(self.body.code).toBe('SELF_REVIEW');
    // Fremde Einträge: unsichtbar für Mitarbeitende, nicht änderbar auch für Administration
    await member.get(`${E}/time-entries/${own.id}`).expect(404);
    await member.delete(`${E}/time-entries/${own.id}`).set('Origin', ORIGIN).expect(404);
    const { body: memberEntries } = await member.get(`${E}/time-entries`).expect(200);
    const draft = memberEntries.items.find((e: { status: string }) => e.status === 'draft');
    await admin.patch(`${E}/time-entries/${draft.id}`).set('Origin', ORIGIN).send({ minutes: 1 }).expect(404);
    await admin.get(`${E}/time-entries/${draft.id}`).expect(200);
    // Übersicht aller Mitglieder nur mit Recht
    await member.get(`${E}/time-entries`).query({ scope: 'all' }).expect(403);
    const all = await admin.get(`${E}/time-entries`).query({ scope: 'all', status: 'submitted' }).expect(200);
    expect(new Set(all.body.items.map((e: { person: { displayName: string } }) => e.person.displayName)).size).toBeGreaterThan(1);
    // Mandantenübergreifend: Berater sieht in jedem Mandanten nur dessen Einträge
    const consultant = await login(app, USERS.consultant);
    const inEnergy = await consultant.get(`${E}/time-entries`).expect(200);
    expect(inEnergy.body.total).toBeGreaterThan(0);
    await consultant.get(`${I}/time-entries`).expect(403); // dort nur Lesezugriff
  });

  it('Dashboard zeigt Projekte, eigene Zeit und offene Freigaben', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const d = await admin.get(`${E}/dashboard`).expect(200);
    expect(d.body.openProjectCount).toBeGreaterThan(0);
    expect(d.body.pendingApprovalCount).toBeGreaterThan(0);
    const viewer = await login(app, USERS.energyViewer);
    const v = await viewer.get(`${E}/dashboard`).expect(200);
    expect(v.body).toMatchObject({ myRecentMinutes: null, pendingApprovalCount: null });
  });
});

describe('Modulabhängigkeiten', () => {
  it('sperrt Zeiterfassung mit dem Modul und verlangt Projekte', async () => {
    const studio = await login(app, USERS.studio);
    const tenants = await studio.get('/api/v1/studio/tenants').expect(200);
    const tenantId = tenants.body.find((t: { slug: string }) => t.slug === 'demo-energie').id;
    const blocked = await studio
      .put(`/api/v1/studio/tenants/${tenantId}/modules/projects`)
      .set('Origin', ORIGIN)
      .send({ enabled: false })
      .expect(409);
    expect(blocked.body.code).toBe('MODULE_HAS_DEPENDENTS');
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/time`).set('Origin', ORIGIN).send({ enabled: false }).expect(204);
    const member = await login(app, USERS.energyMember);
    expect((await member.get(`${E}/time-entries`).expect(403)).body.code).toBe('MODULE_DISABLED');
    // Projektdetail ohne Zeitsumme, wenn das Modul aus ist
    const admin = await login(app, USERS.energyAdmin);
    expect((await admin.get(`${E}/projects/${activeProjectId}`).expect(200)).body.time).toBeNull();
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/tasks`).set('Origin', ORIGIN).send({ enabled: false }).expect(204);
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/projects`).set('Origin', ORIGIN).send({ enabled: false }).expect(204);
    const missing = await studio
      .put(`/api/v1/studio/tenants/${tenantId}/modules/time`)
      .set('Origin', ORIGIN)
      .send({ enabled: true })
      .expect(409);
    expect(missing.body.code).toBe('MODULE_MISSING_DEPENDENCIES');
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/projects`).set('Origin', ORIGIN).send({ enabled: true }).expect(204);
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/time`).set('Origin', ORIGIN).send({ enabled: true }).expect(204);
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/tasks`).set('Origin', ORIGIN).send({ enabled: true }).expect(204);
    await member.get(`${E}/time-entries`).expect(200);
  });
});
