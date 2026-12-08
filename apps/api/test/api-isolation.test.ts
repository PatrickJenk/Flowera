import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let engineeringCompanyId: string;
let engineeringPersonId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  engineeringCompanyId = (await prisma.contact.findFirstOrThrow({ where: { tenantId: tenant.id, type: 'company' } })).id;
  engineeringPersonId = (await prisma.contact.findFirstOrThrow({ where: { tenantId: tenant.id, type: 'person' } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

describe('Authentifizierung', () => {
  it('verweigert anonyme Zugriffe mit 401', async () => {
    const res = await request(app.getHttpServer()).get(`${E}/contacts`).expect(401);
    expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(res.body.requestId).toBeTruthy();
  });
  it('lehnt unbekannte Benutzer im Testmodus ab', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/dev-login')
      .set('Origin', ORIGIN)
      .send({ email: 'niemand@x.example' })
      .expect(401);
  });
  it('widerruft die Session beim Abmelden', async () => {
    const agent = await login(app, USERS.energyAdmin);
    await agent.get('/api/v1/auth/me').expect(200);
    await agent.post('/api/v1/auth/logout').set('Origin', ORIGIN).expect(204);
    await agent.get('/api/v1/auth/me').expect(401);
  });
  it('liefert nur aktive Mitgliedschaften', async () => {
    const agent = await login(app, USERS.consultant);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.memberships.map((m: { tenantSlug: string }) => m.tenantSlug).sort()).toEqual(['demo-energie', 'demo-ingenieure']);
  });
});

describe('CSRF Schutz', () => {
  it('verweigert zustandsändernde Anfragen ohne oder mit fremdem Origin', async () => {
    const agent = await login(app, USERS.energyAdmin);
    await agent.post(`${E}/contacts`).send({ type: 'company', name: 'X' }).expect(403);
    const res = await agent.post(`${E}/contacts`).set('Origin', 'https://evil.example').send({ type: 'company', name: 'X' }).expect(403);
    expect(res.body.code).toBe('CSRF_REJECTED');
  });
});

describe('Mandantentrennung über die API', () => {
  it('verweigert fremde und unbekannte Mandanten identisch mit 403', async () => {
    const agent = await login(app, USERS.energyAdmin);
    const foreign = await agent.get(`${I}/contacts`).expect(403);
    const unknown = await agent.get('/api/v1/t/gibt-es-nicht/contacts').expect(403);
    expect(foreign.body.code).toBe(unknown.body.code);
    await agent.get(`${I}/context`).expect(403);
    await agent.get(`${I}/members`).expect(403);
  });

  it('kann fremde Datensätze über die eigene Mandanten-URL weder lesen, ändern noch löschen', async () => {
    const agent = await login(app, USERS.energyAdmin);
    await agent.get(`${E}/contacts/${engineeringCompanyId}`).expect(404);
    await agent.patch(`${E}/contacts/${engineeringCompanyId}`).set('Origin', ORIGIN).send({ name: 'gehackt' }).expect(404);
    await agent.delete(`${E}/contacts/${engineeringPersonId}`).set('Origin', ORIGIN).expect(404);
    const owner = ownerClient();
    const company = await owner.contact.findUniqueOrThrow({ where: { id: engineeringCompanyId } });
    expect(company.name).not.toBe('gehackt');
    expect(await owner.contact.count({ where: { id: engineeringPersonId } })).toBe(1);
    await owner.$disconnect();
  });

  it('kann keine Referenz auf eine Firma eines anderen Mandanten setzen', async () => {
    const agent = await login(app, USERS.energyAdmin);
    const res = await agent
      .post(`${E}/contacts`)
      .set('Origin', ORIGIN)
      .send({ type: 'person', name: 'Querverweis Test', companyId: engineeringCompanyId })
      .expect(422);
    expect(res.body.fields.companyId).toBeTruthy();
    const list = await agent.get(`${E}/contacts?q=Querverweis`).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('liefert in Listen und Suche ausschliesslich eigene Daten', async () => {
    const agent = await login(app, USERS.energyAdmin);
    const res = await agent.get(`${E}/contacts?pageSize=100`).expect(200);
    const names: string[] = res.body.items.map((c: { name: string }) => c.name);
    expect(names).toContain('Demo Netzbau AG');
    expect(names).not.toContain('Demo Bauherrschaft AG');
    const search = await agent.get(`${E}/contacts?q=Bauherrschaft`).expect(200);
    expect(search.body.total).toBe(0);
  });

  it('gewährt Studio Administratoren keine implizite Einsicht in Kundendaten', async () => {
    const agent = await login(app, USERS.studio);
    await agent.get(`${E}/contacts`).expect(403);
    await agent.get(`${E}/dashboard`).expect(403);
  });

  it('trennt Rollen derselben Person je Mandant', async () => {
    const agent = await login(app, USERS.consultant);
    // In Demo Energie: Mitarbeit (darf schreiben); in Demo Ingenieure: Lesezugriff
    await agent.post(`${E}/contacts`).set('Origin', ORIGIN).send({ type: 'company', name: 'Berater Firma' }).expect(201);
    await agent.post(`${I}/contacts`).set('Origin', ORIGIN).send({ type: 'company', name: 'Berater Firma' }).expect(403);
    await agent.get(`${I}/contacts`).expect(200);
  });
});

describe('Rollen und Berechtigungen', () => {
  it('Lesezugriff darf nicht schreiben', async () => {
    const agent = await login(app, USERS.energyViewer);
    await agent.get(`${E}/contacts`).expect(200);
    const res = await agent.post(`${E}/contacts`).set('Origin', ORIGIN).send({ type: 'company', name: 'X' }).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await agent.get(`${E}/members`).expect(403);
  });
  it('Mitarbeit darf nicht löschen und keine Rollen verwalten', async () => {
    const agent = await login(app, USERS.energyMember);
    const list = await agent.get(`${E}/contacts`).expect(200);
    await agent.delete(`${E}/contacts/${list.body.items[0].id}`).set('Origin', ORIGIN).expect(403);
    await agent.post(`${E}/roles`).set('Origin', ORIGIN).send({ name: 'Neu', permissions: [] }).expect(403);
  });
  it('Mandantenbenutzer haben keinen Zugriff auf Flowera Studio', async () => {
    const agent = await login(app, USERS.energyAdmin);
    await agent.get('/api/v1/studio/tenants').expect(403);
  });
  it('liefert Navigation passend zu Berechtigungen', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const ctx = await viewer.get(`${E}/context`).expect(200);
    expect(ctx.body.navigation.map((n: { path: string }) => n.path)).toEqual([
      'kontakte',
      'projekte',
      'aufgaben',
      'anlagen',
      'instandhaltung',
    ]);
    expect(ctx.body.permissions).toEqual(['assets.read', 'contacts.read', 'maintenance.read', 'projects.read', 'tasks.read']);
  });
});

describe('Kontakte', () => {
  it('validiert Eingaben mit Feldfehlern', async () => {
    const agent = await login(app, USERS.energyAdmin);
    const res = await agent.post(`${E}/contacts`).set('Origin', ORIGIN).send({ type: 'person', name: '', email: 'kaputt' }).expect(400);
    expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED', fields: { name: expect.any(String), email: expect.any(String) } });
  });
  it('erstellt, ändert und löscht mit Audit Einträgen', async () => {
    const agent = await login(app, USERS.energyAdmin);
    const created = await agent
      .post(`${E}/contacts`)
      .set('Origin', ORIGIN)
      .send({ type: 'company', name: 'Lebenszyklus AG', city: 'Biel/Bienne', postalCode: '2502' })
      .expect(201);
    const id = created.body.id;
    const person = await agent
      .post(`${E}/contacts`)
      .set('Origin', ORIGIN)
      .send({ type: 'person', name: 'Erika Beispiel', companyId: id })
      .expect(201);
    expect(person.body.company).toEqual({ id, name: 'Lebenszyklus AG' });
    // Firma mit zugeordneten Personen kann nicht gelöscht werden
    await agent.delete(`${E}/contacts/${id}`).set('Origin', ORIGIN).expect(409);
    await agent.patch(`${E}/contacts/${person.body.id}`).set('Origin', ORIGIN).send({ companyId: null }).expect(200);
    await agent.delete(`${E}/contacts/${id}`).set('Origin', ORIGIN).expect(204);
    await agent.get(`${E}/contacts/${id}`).expect(404);
    const audit = await agent.get(`${E}/audit-events?pageSize=20`).expect(200);
    const actions = audit.body.items.map((a: { action: string }) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['contact.create', 'contact.update', 'contact.delete']));
  });
  it('lehnt ungültige IDs mit 400 ab', async () => {
    const agent = await login(app, USERS.energyAdmin);
    await agent.get(`${E}/contacts/123`).expect(400);
  });
});

describe('Rate Limiting', () => {
  it('begrenzt Anmeldeversuche', async () => {
    const limited = await startApp({ AUTH_RATE_LIMIT_PER_MINUTE: '3' });
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await request(limited.getHttpServer())
          .post('/api/v1/auth/dev-login')
          .set('Origin', ORIGIN)
          .send({ email: 'x@y.example' });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([401, 401, 401, 429, 429]);
    } finally {
      await limited.close();
    }
  });
});
