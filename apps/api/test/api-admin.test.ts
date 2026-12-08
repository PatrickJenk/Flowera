import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, I, ORIGIN, USERS, login, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
});
afterAll(async () => app?.close());

const energyId = async (agent: Awaited<ReturnType<typeof login>>) => {
  const tenants = await agent.get('/api/v1/studio/tenants').expect(200);
  return tenants.body.find((t: { slug: string }) => t.slug === 'demo-energie').id as string;
};

describe('Flowera Studio', () => {
  it('erstellt einen Mandanten aus einer Branchenvorlage mit Audit Eintrag', async () => {
    const studio = await login(app, USERS.studio);
    const res = await studio
      .post('/api/v1/studio/tenants')
      .set('Origin', ORIGIN)
      .send({
        name: 'Test Elektro AG',
        slug: 'test-elektro',
        templateKey: 'craft',
        admin: { email: 'Chef@Test-Elektro.example', displayName: 'Chef Test' },
      })
      .expect(201);
    expect(res.body).toMatchObject({ slug: 'test-elektro', enabledModules: ['contacts', 'projects', 'time', 'tasks'], plannedModules: [] });
    const detail = await studio.get(`/api/v1/studio/tenants/${res.body.id}`).expect(200);
    expect(detail.body.audit.map((a: { action: string }) => a.action)).toContain('tenant.create');
    expect(detail.body.members).toHaveLength(1);
    expect(detail.body.roles.map((r: { key: string }) => r.key).sort()).toEqual(['admin', 'member', 'viewer']);
    // Der neue Administrator kann sich anmelden und sieht seinen Mandanten
    const admin = await login(app, 'chef@test-elektro.example');
    const ctx = await admin.get('/api/v1/t/test-elektro/context').expect(200);
    expect(ctx.body.tenant.name).toBe('Test Elektro AG');
    const contacts = await admin.get('/api/v1/t/test-elektro/contacts').expect(200);
    expect(contacts.body.total).toBe(0);
  });

  it('lehnt doppelte Kurznamen und ungültige Eingaben ab', async () => {
    const studio = await login(app, USERS.studio);
    const dup = await studio
      .post('/api/v1/studio/tenants')
      .set('Origin', ORIGIN)
      .send({ name: 'Doppelt', slug: 'demo-energie', templateKey: 'energy', admin: { email: 'a@b.example', displayName: 'A B' } })
      .expect(409);
    expect(dup.body.code).toBe('SLUG_TAKEN');
    const bad = await studio
      .post('/api/v1/studio/tenants')
      .set('Origin', ORIGIN)
      .send({ name: 'X', slug: 'Ungültig!', templateKey: 'unbekannt', brandColor: '#5EEAD4', admin: { email: 'x', displayName: '' } })
      .expect(400);
    expect(Object.keys(bad.body.fields).sort()).toEqual(['admin.displayName', 'admin.email', 'brandColor', 'name', 'slug', 'templateKey']);
  });

  it('sperrt deaktivierte Module in API und Navigation, Daten bleiben erhalten', async () => {
    const studio = await login(app, USERS.studio);
    const tenantId = await energyId(studio);
    const admin = await login(app, USERS.energyAdmin);
    const before = await admin.get(`${E}/contacts`).expect(200);

    const toggle = (key: string, enabled: boolean) =>
      studio.put(`/api/v1/studio/tenants/${tenantId}/modules/${key}`).set('Origin', ORIGIN).send({ enabled }).expect(204);
    // Abhängige Module zuerst (time, tasks -> projects -> contacts), Anlagen sind unabhängig
    for (const key of ['time', 'tasks', 'projects', 'contacts', 'maintenance', 'assets']) await toggle(key, false);
    const blocked = await admin.get(`${E}/contacts`).expect(403);
    expect(blocked.body.code).toBe('MODULE_DISABLED');
    await admin.post(`${E}/contacts`).set('Origin', ORIGIN).send({ type: 'company', name: 'X' }).expect(403);
    const ctx = await admin.get(`${E}/context`).expect(200);
    expect(ctx.body.navigation).toEqual([]);
    // Rolle behält die Rechte, wirksam sind sie aber nicht, solange die Module aus sind.
    expect(ctx.body.permissions.filter((p: string) => !p.startsWith('core.'))).toEqual([]);
    expect(ctx.body.permissions).toContain('core.members.read');
    expect(ctx.body.enabledModules).not.toContain('contacts');
    const dashboard = await admin.get(`${E}/dashboard`).expect(200);
    expect(dashboard.body.contactCount).toBeNull();
    // Andere Mandanten sind nicht betroffen
    const other = await login(app, USERS.engineeringAdmin);
    await other.get(`${I}/contacts`).expect(200);

    for (const key of ['contacts', 'projects', 'time', 'tasks', 'assets', 'maintenance']) await toggle(key, true);
    const after = await admin.get(`${E}/contacts`).expect(200);
    expect(after.body.total).toBe(before.body.total);
  });

  it('prüft Modulabhängigkeiten und Verfügbarkeit', async () => {
    const studio = await login(app, USERS.studio);
    const tenantId = await energyId(studio);
    // Geplante Module: siehe registry.test.ts (derzeit ist kein reales Modul «geplant»).
    const dependents = await studio
      .put(`/api/v1/studio/tenants/${tenantId}/modules/assets`)
      .set('Origin', ORIGIN)
      .send({ enabled: false })
      .expect(409);
    expect(dependents.body.code).toBe('MODULE_HAS_DEPENDENTS');
    const core = await studio
      .put(`/api/v1/studio/tenants/${tenantId}/modules/core`)
      .set('Origin', ORIGIN)
      .send({ enabled: false })
      .expect(409);
    expect(core.body.code).toBe('MODULE_CORE');
    await studio.put(`/api/v1/studio/tenants/${tenantId}/modules/unbekannt`).set('Origin', ORIGIN).send({ enabled: true }).expect(409);
  });

  it('sperrt Mandanten und validiert Branding', async () => {
    const studio = await login(app, USERS.studio);
    const tenantId = await energyId(studio);
    await studio.patch(`/api/v1/studio/tenants/${tenantId}`).set('Origin', ORIGIN).send({ brandColor: '#FFFF00' }).expect(400);
    await studio.patch(`/api/v1/studio/tenants/${tenantId}`).set('Origin', ORIGIN).send({ status: 'suspended' }).expect(204);
    const admin = await login(app, USERS.energyAdmin);
    const res = await admin.get(`${E}/context`).expect(403);
    expect(res.body.code).toBe('TENANT_SUSPENDED');
    await studio
      .patch(`/api/v1/studio/tenants/${tenantId}`)
      .set('Origin', ORIGIN)
      .send({ status: 'active', brandColor: '#115E59' })
      .expect(204);
    const ok = await admin.get(`${E}/context`).expect(200);
    expect(ok.body.tenant.brandColor).toBe('#115E59');
  });

  it('fügt Mitglieder nur mit Rollen des eigenen Mandanten hinzu', async () => {
    const studio = await login(app, USERS.studio);
    const tenants = await studio.get('/api/v1/studio/tenants').expect(200);
    const engineering = tenants.body.find((t: { slug: string }) => t.slug === 'demo-ingenieure');
    const energy = tenants.body.find((t: { slug: string }) => t.slug === 'demo-energie');
    const foreignRole = (await studio.get(`/api/v1/studio/tenants/${engineering.id}`)).body.roles[0].id;
    await studio
      .post(`/api/v1/studio/tenants/${energy.id}/members`)
      .set('Origin', ORIGIN)
      .send({ email: 'neu@demo-energie.example', displayName: 'Neu Person', roleId: foreignRole })
      .expect(422);
    const ownRole = (await studio.get(`/api/v1/studio/tenants/${energy.id}`)).body.roles.find(
      (r: { key: string }) => r.key === 'viewer',
    ).id;
    await studio
      .post(`/api/v1/studio/tenants/${energy.id}/members`)
      .set('Origin', ORIGIN)
      .send({ email: 'neu@demo-energie.example', displayName: 'Neu Person', roleId: ownRole })
      .expect(201);
    await studio
      .post(`/api/v1/studio/tenants/${energy.id}/members`)
      .set('Origin', ORIGIN)
      .send({ email: 'neu@demo-energie.example', displayName: 'Neu Person', roleId: ownRole })
      .expect(409);
  });
});

describe('Rollenverwaltung im Mandanten', () => {
  it('verhindert Rechteausweitung', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const roles = (await admin.get(`${E}/roles`).expect(200)).body as Array<{ id: string; key: string | null }>;
    const adminRole = roles.find((r) => r.key === 'admin')!.id;
    const viewerRole = roles.find((r) => r.key === 'viewer')!.id;

    // Eigene Rolle mit Benutzerverwaltung, aber ohne Löschrecht
    const created = await admin
      .post(`${E}/roles`)
      .set('Origin', ORIGIN)
      .send({
        name: 'Personalverantwortung',
        permissions: [
          'core.members.read',
          'core.members.manage',
          'contacts.read',
          'projects.read',
          'assets.read',
          'maintenance.read',
          'tasks.read',
        ],
      })
      .expect(201);
    const members = (await admin.get(`${E}/members`).expect(200)).body as Array<{ id: string; email: string }>;
    const marco = members.find((m) => m.email === USERS.energyMember)!;
    const lea = members.find((m) => m.email === USERS.energyViewer)!;
    await admin.patch(`${E}/members/${marco.id}`).set('Origin', ORIGIN).send({ roleId: created.body.id }).expect(204);

    const hr = await login(app, USERS.energyMember);
    // Darf niemandem Administration geben
    const escalate = await hr.patch(`${E}/members/${lea.id}`).set('Origin', ORIGIN).send({ roleId: adminRole }).expect(403);
    expect(escalate.body.code).toBe('PRIVILEGE_ESCALATION');
    // Darf die eigene Mitgliedschaft nicht ändern
    await hr.patch(`${E}/members/${marco.id}`).set('Origin', ORIGIN).send({ roleId: adminRole }).expect(403);
    // Darf Administratoren nicht herabstufen
    const anna = members.find((m) => m.email === USERS.energyAdmin)!;
    await hr.patch(`${E}/members/${anna.id}`).set('Origin', ORIGIN).send({ roleId: viewerRole }).expect(403);
    // Darf Personen mit weniger Rechten verwalten
    await hr.patch(`${E}/members/${lea.id}`).set('Origin', ORIGIN).send({ status: 'disabled' }).expect(204);
    const leaAgent = await login(app, USERS.energyViewer);
    await leaAgent.get(`${E}/contacts`).expect(403);
  });

  it('schützt Systemrollen und lehnt unbekannte Berechtigungen ab', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const roles = (await admin.get(`${E}/roles`).expect(200)).body as Array<{ id: string; key: string | null }>;
    const viewer = roles.find((r) => r.key === 'viewer')!.id;
    await admin.patch(`${E}/roles/${viewer}`).set('Origin', ORIGIN).send({ name: 'Geändert', permissions: [] }).expect(403);
    await admin.delete(`${E}/roles/${viewer}`).set('Origin', ORIGIN).expect(403);
    const res = await admin
      .post(`${E}/roles`)
      .set('Origin', ORIGIN)
      .send({ name: 'Alles', permissions: ['*'] })
      .expect(422);
    expect(res.body.fields.permissions).toContain('*');
    await admin
      .post(`${E}/roles`)
      .set('Origin', ORIGIN)
      .send({ name: 'Leer', permissions: ['studio.tenants.manage'] })
      .expect(422);
  });

  it('löscht nur unbenutzte eigene Rollen', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const role = await admin
      .post(`${E}/roles`)
      .set('Origin', ORIGIN)
      .send({ name: 'Temporär', permissions: ['contacts.read'] })
      .expect(201);
    await admin.delete(`${E}/roles/${role.body.id}`).set('Origin', ORIGIN).expect(204);
    // Rollen-IDs anderer Mandanten sind nicht sichtbar
    const other = await login(app, USERS.engineeringAdmin);
    const otherRoles = (await other.get(`${I}/roles`).expect(200)).body as Array<{ id: string; key: string | null }>;
    await admin.delete(`${E}/roles/${otherRoles[0]!.id}`).set('Origin', ORIGIN).expect(404);
  });
});
