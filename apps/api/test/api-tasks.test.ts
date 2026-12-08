import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, todayInZurich } from '../src/common/dates.js';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyTenantId: string;
let activeProjectId: string;
let plannedProjectId: string;
let foreignProjectId: string;
let marcoId: string;
let ivoId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  energyTenantId = energy.id;
  activeProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, number: 'P-2026-001' } })).id;
  plannedProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, number: 'P-2026-002' } })).id;
  foreignProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: engineering.id } })).id;
  marcoId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.energyMember } })).id;
  ivoId = (await prisma.user.findUniqueOrThrow({ where: { email: USERS.engineeringAdmin } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

type TaskItem = { title: string; status: string; overdue: boolean; dueDate: string | null; assignee: { userId: string } | null };

describe('Aufgaben', () => {
  it('listet Demoaufgaben mit Filtern, Sortierung und Dashboard-Zahlen', async () => {
    const viewer = await login(app, USERS.energyViewer);
    expect((await viewer.get(`${E}/tasks`).expect(200)).body.total).toBe(5);
    const active = await viewer.get(`${E}/tasks`).query({ status: 'active' }).expect(200);
    expect(active.body.total).toBe(4);
    // Fälligkeit aufsteigend, Aufgaben ohne Fälligkeit am Schluss
    expect(active.body.items.map((t: TaskItem) => t.title)).toEqual([
      'Baugesuch Kabelersatz prüfen (Demo)',
      'Offerte Trafoservice einholen (Demo)',
      'Schlüsselliste Trafostationen aktualisieren (Demo)',
      'Sicherheitsschulung planen (Demo)',
    ]);
    const overdue = await viewer.get(`${E}/tasks`).query({ overdue: 'true' }).expect(200);
    expect(overdue.body.items.map((t: TaskItem) => [t.title, t.overdue])).toEqual([['Baugesuch Kabelersatz prüfen (Demo)', true]]);
    // Erledigte Aufgaben sind nie überfällig
    const done = await viewer.get(`${E}/tasks`).query({ status: 'done' }).expect(200);
    expect(done.body.items).toHaveLength(1);
    expect(done.body.items[0]).toMatchObject({ overdue: false, completedBy: { displayName: 'Marco Brunner (Demo)' } });
    const byProject = await viewer.get(`${E}/tasks`).query({ projectId: activeProjectId }).expect(200);
    expect(byProject.body.items.map((t: TaskItem) => t.title)).toEqual(['Offerte Trafoservice einholen (Demo)']);
    expect(byProject.body.items[0].project).toMatchObject({ number: 'P-2026-001' });
    const search = await viewer.get(`${E}/tasks`).query({ q: 'p-2026-002' }).expect(200);
    expect(search.body.total).toBe(1);

    const member = await login(app, USERS.energyMember);
    const mine = await member.get(`${E}/tasks`).query({ assignee: 'me', status: 'active' }).expect(200);
    expect(mine.body.total).toBe(2);
    expect(mine.body.items.every((t: TaskItem) => t.assignee?.userId === marcoId)).toBe(true);
    const dashboard = await member.get(`${E}/dashboard`).expect(200);
    expect(dashboard.body).toMatchObject({ myOpenTaskCount: 2, myOverdueTaskCount: 1 });
    // Der andere Mandant sieht nur seine eigenen Aufgaben
    const ivo = await login(app, USERS.engineeringAdmin);
    expect((await ivo.get(`${I}/tasks`).expect(200)).body.total).toBe(2);
  });

  it('erfasst, ändert, erledigt und öffnet Aufgaben wieder, mit Audit', async () => {
    const member = await login(app, USERS.energyMember);
    const created = await member
      .post(`${E}/tasks`)
      .set('Origin', ORIGIN)
      .send({ title: '  Material bestellen  ', projectId: activeProjectId, assigneeId: marcoId, dueDate: addDays(todayInZurich(), 2) })
      .expect(201);
    expect(created.body).toMatchObject({
      title: 'Material bestellen',
      status: 'open',
      priority: 'normal',
      overdue: false,
      createdBy: { userId: marcoId },
      completedAt: null,
    });
    const id = created.body.id as string;
    const patch = (body: object) => member.patch(`${E}/tasks/${id}`).set('Origin', ORIGIN).send(body);

    const done = await patch({ status: 'done' }).expect(200);
    expect(done.body).toMatchObject({ status: 'done', completedBy: { userId: marcoId } });
    expect(done.body.completedAt).toBeTruthy();
    expect((await patch({ status: 'done' }).expect(409)).body.code).toBe('TASK_STATUS_UNCHANGED');
    const reopened = await patch({ status: 'open' }).expect(200);
    expect(reopened.body).toMatchObject({ status: 'open', completedAt: null, completedBy: null });
    const edited = await patch({ title: 'Material bestellen (Kabel)', dueDate: '', projectId: '', priority: 'high' }).expect(200);
    expect(edited.body).toMatchObject({ title: 'Material bestellen (Kabel)', dueDate: null, project: null, priority: 'high' });
    expect((await patch({}).expect(400)).body.code).toBe('VALIDATION_FAILED');
    await patch({ title: ' ' }).expect(400);

    const prisma = ownerClient();
    try {
      const events = await prisma.auditEvent.findMany({ where: { objectId: id }, orderBy: { createdAt: 'asc' } });
      expect(events.map((e) => e.action)).toEqual(['task.create', 'task.status', 'task.status', 'task.update']);
      expect((events[3]!.metadata as { fields: string[] }).fields.sort()).toEqual(['dueDate', 'priority', 'projectId', 'title']);
    } finally {
      await prisma.$disconnect();
    }
  });

  it('lehnt fremde Projekte und Personen ab und kennt fremde Aufgaben nicht', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const foreignProject = await admin
      .post(`${E}/tasks`)
      .set('Origin', ORIGIN)
      .send({ title: 'X', projectId: foreignProjectId })
      .expect(422);
    expect(foreignProject.body.fields).toEqual({ projectId: 'Projekt nicht gefunden' });
    const foreignPerson = await admin.post(`${E}/tasks`).set('Origin', ORIGIN).send({ title: 'X', assigneeId: ivoId }).expect(422);
    expect(foreignPerson.body.fields).toEqual({ assigneeId: 'Person ist kein aktives Mitglied' });
    await admin.post(`${E}/tasks`).set('Origin', ORIGIN).send({ title: 'X', dueDate: '2026-02-30' }).expect(400);

    const ivo = await login(app, USERS.engineeringAdmin);
    const foreignTask = (await ivo.get(`${I}/tasks`).expect(200)).body.items[0].id as string;
    await admin.get(`${E}/tasks/${foreignTask}`).expect(404);
    await admin.patch(`${E}/tasks/${foreignTask}`).set('Origin', ORIGIN).send({ status: 'done' }).expect(404);
    await admin.delete(`${E}/tasks/${foreignTask}`).set('Origin', ORIGIN).expect(404);
    await ivo.get(`${I}/tasks/${foreignTask}`).expect(200);
  });

  it('setzt Rollen, Projektbezug und Modulaktivierung serverseitig durch', async () => {
    const viewer = await login(app, USERS.energyViewer);
    await viewer.post(`${E}/tasks`).set('Origin', ORIGIN).send({ title: 'X' }).expect(403);
    const member = await login(app, USERS.energyMember);
    const task = (await member.get(`${E}/tasks`).query({ projectId: plannedProjectId }).expect(200)).body.items[0];
    await member.delete(`${E}/tasks/${task.id}`).set('Origin', ORIGIN).expect(403);

    // Projekt mit Aufgaben kann nicht gelöscht werden, nach dem Löschen der Aufgabe schon.
    const admin = await login(app, USERS.energyAdmin);
    const blocked = await admin.delete(`${E}/projects/${plannedProjectId}`).set('Origin', ORIGIN).expect(409);
    expect(blocked.body.code).toBe('PROJECT_IN_USE');
    await admin.delete(`${E}/tasks/${task.id}`).set('Origin', ORIGIN).expect(204);
    await admin.delete(`${E}/projects/${plannedProjectId}`).set('Origin', ORIGIN).expect(204);

    const studio = await login(app, USERS.studio);
    const toggle = (enabled: boolean) =>
      studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/tasks`).set('Origin', ORIGIN).send({ enabled }).expect(204);
    await toggle(false);
    expect((await member.get(`${E}/tasks`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const dashboard = await member.get(`${E}/dashboard`).expect(200);
    expect(dashboard.body).toMatchObject({ myOpenTaskCount: null, myOverdueTaskCount: null });
    const context = await member.get(`${E}/context`).expect(200);
    expect(context.body.permissions).not.toContain('tasks.read');
    await toggle(true);
    expect((await member.get(`${E}/tasks`).expect(200)).body.total).toBeGreaterThan(0);
  });
});
