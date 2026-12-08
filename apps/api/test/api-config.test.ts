import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

/** 1x1 PNG (gültige Signatur). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let app: INestApplication;
let energyId: string;
let engineeringId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  energyId = (await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } })).id;
  engineeringId = (await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const base = (id: string) => `/api/v1/studio/tenants/${id}`;

describe('Konfigurationsversionen', () => {
  it('startet mit Version 1 aus der Mandantenerstellung', async () => {
    const studio = await login(app, USERS.studio);
    const state = await studio.get(`${base(energyId)}/config`).expect(200);
    expect(state.body.currentVersion).toBe(1);
    expect(state.body.versions).toHaveLength(1);
    expect(state.body.versions[0]).toMatchObject({ version: 1, source: 'create' });
    expect(state.body.current).toEqual({
      name: 'Demo Energie AG',
      brandColor: '#0F766E',
      modules: ['assets', 'contacts', 'maintenance', 'projects', 'tasks', 'time'],
      logoAssetId: null,
    });
  });

  it('zeigt Unterschiede und Probleme in der Vorschau', async () => {
    const studio = await login(app, USERS.studio);
    const { body: state } = await studio.get(`${base(energyId)}/config`).expect(200);
    const preview = await studio
      .post(`${base(energyId)}/config/preview`)
      .set('Origin', ORIGIN)
      .send({ config: { ...state.current, name: 'Demo Energie AG Neu', modules: ['projects', 'time', 'maintenance'] } })
      .expect(200);
    expect(preview.body.publishable).toBe(false);
    expect(preview.body.changes).toEqual(
      expect.arrayContaining([
        { field: 'name', from: 'Demo Energie AG', to: 'Demo Energie AG Neu' },
        { field: 'module', module: 'assets', moduleName: 'Anlagen', to: 'disabled' },
        { field: 'module', module: 'contacts', moduleName: 'Kontakte', to: 'disabled' },
      ]),
    );
    expect(preview.body.problems.map((p: { module: string; reason: string }) => `${p.module}:${p.reason}`).sort()).toEqual([
      'maintenance:missing-dependencies',
      'projects:missing-dependencies',
    ]);
  });

  it('veröffentlicht mit optimistischer Sperre und protokolliert', async () => {
    const studio = await login(app, USERS.studio);
    const { body: state } = await studio.get(`${base(energyId)}/config`).expect(200);
    const config = { ...state.current, name: 'Demo Energie AG (Pilot)', brandColor: '#1e40af', modules: ['contacts', 'projects'] };
    const stale = await studio
      .post(`${base(energyId)}/config`)
      .set('Origin', ORIGIN)
      .send({ config, expectedVersion: 0 })
      .expect(409);
    expect(stale.body.code).toBe('CONFIG_VERSION_CONFLICT');
    const invalid = await studio
      .post(`${base(energyId)}/config`)
      .set('Origin', ORIGIN)
      .send({ config: { ...config, modules: ['time'] }, expectedVersion: 1 })
      .expect(422);
    expect(invalid.body.code).toBe('CONFIG_INVALID');
    const published = await studio
      .post(`${base(energyId)}/config`)
      .set('Origin', ORIGIN)
      .send({ config, expectedVersion: 1, note: 'Pilotstart ohne Zeiterfassung' })
      .expect(201);
    expect(published.body).toEqual({ version: 2 });
    const unchanged = await studio
      .post(`${base(energyId)}/config`)
      .set('Origin', ORIGIN)
      .send({ config, expectedVersion: 2 })
      .expect(422);
    expect(unchanged.body.code).toBe('CONFIG_UNCHANGED');

    const member = await login(app, USERS.energyMember);
    expect((await member.get(`${E}/time-entries`).expect(403)).body.code).toBe('MODULE_DISABLED');
    const ctx = await member.get(`${E}/context`).expect(200);
    expect(ctx.body.tenant).toMatchObject({ name: 'Demo Energie AG (Pilot)', brandColor: '#1E40AF', logoUrl: null });
    const detail = await studio.get(base(energyId)).expect(200);
    expect(detail.body.audit.map((a: { action: string }) => a.action)).toContain('config.publish');
    // Kein Zugriff für Mandanten-Administratoren
    const admin = await login(app, USERS.energyAdmin);
    await admin.get(`${base(energyId)}/config`).expect(403);
  });

  it('versioniert auch Einzeländerungen, aber nicht den Betriebsstatus', async () => {
    const studio = await login(app, USERS.studio);
    await studio
      .put(`${base(energyId)}/modules/time`)
      .set('Origin', ORIGIN)
      .send({ enabled: true })
      .expect(204);
    await studio.patch(base(energyId)).set('Origin', ORIGIN).send({ brandColor: '#0F766E' }).expect(204);
    await studio.patch(base(energyId)).set('Origin', ORIGIN).send({ status: 'suspended' }).expect(204);
    await studio.patch(base(energyId)).set('Origin', ORIGIN).send({ status: 'active' }).expect(204);
    const { body } = await studio.get(`${base(energyId)}/config`).expect(200);
    expect(body.currentVersion).toBe(4);
    expect(body.versions.slice(0, 2).map((v: { source: string; note: string | null }) => [v.source, v.note])).toEqual([
      ['tenant', null],
      ['module', 'Zeiterfassung aktiviert'],
    ]);
    expect(body.versions[0].createdBy).toBe('Studio Admin (Demo)');
  });

  it('setzt auf eine frühere Version zurück, Fachdaten bleiben erhalten', async () => {
    const studio = await login(app, USERS.studio);
    const prisma = ownerClient();
    const entriesBefore = await prisma.timeEntry.count({ where: { tenantId: energyId } });
    const preview = await studio.get(`${base(energyId)}/config/versions/1/preview`).expect(200);
    expect(preview.body.changes).toEqual([
      { field: 'name', from: 'Demo Energie AG (Pilot)', to: 'Demo Energie AG' },
      { field: 'module', module: 'assets', moduleName: 'Anlagen', to: 'enabled' },
      { field: 'module', module: 'maintenance', moduleName: 'Instandhaltung', to: 'enabled' },
      { field: 'module', module: 'tasks', moduleName: 'Aufgaben', to: 'enabled' },
    ]);
    await studio
      .post(`${base(energyId)}/config/versions/1/restore`)
      .set('Origin', ORIGIN)
      .send({ expectedVersion: 3 })
      .expect(409);
    const restored = await studio
      .post(`${base(energyId)}/config/versions/1/restore`)
      .set('Origin', ORIGIN)
      .send({ expectedVersion: 4 })
      .expect(201);
    expect(restored.body).toEqual({ version: 5 });
    const { body } = await studio.get(`${base(energyId)}/config`).expect(200);
    expect(body.current).toEqual(body.versions.find((v: { version: number }) => v.version === 1).config);
    expect(body.versions[0]).toMatchObject({ source: 'restore', note: 'Zurückgesetzt auf Version 1' });
    expect(await prisma.timeEntry.count({ where: { tenantId: energyId } })).toBe(entriesBefore);
    await prisma.$disconnect();
    await studio.get(`${base(energyId)}/config/versions/99/preview`).expect(404);
  });
});

describe('Logo', () => {
  it('prüft Dateisignatur und Grösse', async () => {
    const studio = await login(app, USERS.studio);
    const upload = (body: Buffer, type = 'image/png') =>
      studio
        .post(`${base(energyId)}/logo`)
        .set('Origin', ORIGIN)
        .set('Content-Type', type)
        .send(body);
    expect(
      (await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')).expect(422)).body.code,
    ).toBe('LOGO_INVALID');
    expect((await upload(Buffer.from('kein bild'), 'application/octet-stream').expect(422)).body.code).toBe('LOGO_INVALID');
    expect((await upload(Buffer.concat([PNG, Buffer.alloc(300 * 1024)])).expect(422)).body.code).toBe('LOGO_TOO_LARGE');
    // Ohne Rohdaten (JSON) kein Upload
    await studio
      .post(`${base(energyId)}/logo`)
      .set('Origin', ORIGIN)
      .send({ data: 'x' })
      .expect(422);
  });

  it('wird über eine Konfigurationsversion wirksam und ist nur für Mitglieder sichtbar', async () => {
    const studio = await login(app, USERS.studio);
    const { body: asset } = await studio
      .post(`${base(energyId)}/logo`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(201);
    expect(asset).toMatchObject({ contentType: 'image/png', byteSize: PNG.length });
    const { body: foreignAsset } = await studio
      .post(`${base(engineeringId)}/logo`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(201);
    const { body: state } = await studio.get(`${base(energyId)}/config`).expect(200);
    // Logo eines anderen Mandanten ist nicht verwendbar (Service und Fremdschlüssel)
    const foreign = await studio
      .post(`${base(energyId)}/config/preview`)
      .set('Origin', ORIGIN)
      .send({ config: { ...state.current, logoAssetId: foreignAsset.id } })
      .expect(200);
    expect(foreign.body.problems).toEqual([{ module: 'logo', reason: 'unknown-asset', message: 'Logo nicht gefunden' }]);
    await studio.get(`${base(engineeringId)}/assets/${asset.id}`).expect(404);
    const preview = await studio.get(`${base(energyId)}/assets/${asset.id}`).expect(200);
    expect(preview.headers['content-type']).toBe('image/png');

    await studio
      .post(`${base(energyId)}/config`)
      .set('Origin', ORIGIN)
      .send({ config: { ...state.current, logoAssetId: asset.id }, expectedVersion: state.currentVersion })
      .expect(201);
    const member = await login(app, USERS.energyViewer);
    const ctx = await member.get(`${E}/context`).expect(200);
    expect(ctx.body.tenant.logoUrl).toBe(`/api/v1/t/demo-energie/logo?v=${asset.id}`);
    const logo = await member.get(`${E}/logo`).expect(200);
    expect(logo.headers).toMatchObject({ 'content-type': 'image/png', 'x-content-type-options': 'nosniff' });
    expect(logo.headers['content-security-policy']).toContain("default-src 'none'");
    expect(Buffer.compare(logo.body as Buffer, PNG)).toBe(0);
    // Fremde Mitglieder: kein Zugriff; eigener Mandant ohne Logo: 404
    const other = await login(app, USERS.engineeringAdmin);
    await other.get(`${E}/logo`).expect(403);
    await other.get(`${I}/logo`).expect(404);

    const prisma = ownerClient();
    await expect(prisma.tenant.update({ where: { id: engineeringId }, data: { logoAssetId: asset.id } })).rejects.toThrow();
    await prisma.$disconnect();
  });
});
