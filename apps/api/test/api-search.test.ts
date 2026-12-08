import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, I, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  await prisma.contact.create({ data: { tenantId: engineering.id, type: 'company', name: 'Geheimkunde Trafo AG' } });
  // Namen mit LIKE-Sonderzeichen: müssen als Text gefunden werden, nicht als Platzhalter.
  await prisma.contact.create({ data: { tenantId: engineering.id, type: 'company', name: 'Rabatt 50% AG' } });
  await prisma.contact.create({ data: { tenantId: engineering.id, type: 'company', name: 'Netz_Nord GmbH' } });
  await prisma.contact.create({ data: { tenantId: engineering.id, type: 'company', name: 'Pfad\\Test AG' } });
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

type Group = { type: string; total: number; items: Array<{ id: string; number: string | null; title: string; detail: string | null }> };
const group = (body: { groups: Group[] }, type: string) => body.groups.find((g) => g.type === type);

describe('Globale Suche (ADR 0017)', () => {
  it('findet Anlagen, Aufträge und Kontakte und sucht nach Auftragsnummern', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const res = await admin.get(`${E}/search`).query({ q: 'trafo' }).expect(200);
    expect(res.body.q).toBe('trafo');
    expect(res.body.groups.map((g: Group) => g.type)).toEqual(['contact', 'project', 'task', 'asset', 'maintenance']);
    const assets = group(res.body, 'asset')!;
    expect(assets.items.map((a) => a.number)).toEqual(expect.arrayContaining(['TS-101']));
    expect(assets.items.find((a) => a.number === 'TS-101')!.detail).toMatch(/^Trafostation/);
    expect(group(res.body, 'maintenance')!.items.map((o) => o.title)).toEqual(
      expect.arrayContaining(['Jahresinspektion Trafostation (Demo)']),
    );
    // Kein Treffer aus einem anderen Mandanten
    expect(group(res.body, 'contact')!.items.map((c) => c.title)).not.toContain('Geheimkunde Trafo AG');

    const byNumber = await admin.get(`${E}/search`).query({ q: 'IH-000001' }).expect(200);
    expect(group(byNumber.body, 'maintenance')!.items.map((o) => o.number)).toEqual(['IH-000001']);
  });

  it('begrenzt die Treffer und zählt das Total', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const res = await admin.get(`${E}/search`).query({ q: 'demo' }).expect(200);
    const maintenance = group(res.body, 'maintenance')!;
    expect(maintenance.items.length).toBeLessThanOrEqual(5);
    expect(maintenance.total).toBeGreaterThanOrEqual(maintenance.items.length);
    const assets = group(res.body, 'asset')!;
    expect(assets.total).toBeGreaterThan(5);
    expect(assets.items).toHaveLength(5);
  });

  it('zeigt nur Bereiche mit aktivem Modul und Leserecht', async () => {
    const ivo = await login(app, USERS.engineeringAdmin);
    const res = await ivo.get(`${I}/search`).query({ q: 'trafo' }).expect(200);
    // Ingenieurbüro: ohne Anlagen und Instandhaltung
    expect(res.body.groups.map((g: Group) => g.type)).toEqual(['contact', 'project', 'task']);
    expect(group(res.body, 'contact')!.items.map((c) => c.title)).toEqual(['Geheimkunde Trafo AG']);
    // Fremder Mandant über die URL
    await ivo.get(`${E}/search`).query({ q: 'trafo' }).expect(403);
  });

  it('prüft Eingaben, Anmeldung und behandelt Platzhalter als Text', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const short = await admin.get(`${E}/search`).query({ q: ' a ' }).expect(400);
    expect(short.body.fields).toEqual({ q: 'Mindestens 2 Zeichen eingeben' });
    await admin
      .get(`${E}/search`)
      .query({ q: 'x'.repeat(101) })
      .expect(400);
    await request(app.getHttpServer()).get(`${E}/search`).query({ q: 'trafo' }).expect(401);
    const wildcard = await admin.get(`${E}/search`).query({ q: '%%' }).expect(200);
    expect(wildcard.body.groups.every((g: Group) => g.total === 0)).toBe(true);
    const underscore = await admin.get(`${E}/search`).query({ q: '__' }).expect(200);
    expect(underscore.body.groups.every((g: Group) => g.total === 0)).toBe(true);
    // Gleiche Regel in den Listen
    for (const path of ['contacts', 'projects', 'tasks', 'assets', 'maintenance-orders', 'maintenance-plans']) {
      expect((await admin.get(`${E}/${path}`).query({ q: '%' }).expect(200)).body.total).toBe(0);
    }
    // Sonderzeichen werden als Text gefunden, exakt und nur dort
    const ivo = await login(app, USERS.engineeringAdmin);
    const titles = async (q: string) =>
      group((await ivo.get(`${I}/search`).query({ q }).expect(200)).body, 'contact')!.items.map((c) => c.title);
    expect(await titles('0%')).toEqual(['Rabatt 50% AG']);
    expect(await titles('z_')).toEqual(['Netz_Nord GmbH']);
    expect(await titles('d\\T')).toEqual(['Pfad\\Test AG']);
    const list = await ivo.get(`${I}/contacts`).query({ q: '%' }).expect(200);
    expect(list.body.items.map((c: { name: string }) => c.name)).toEqual(['Rabatt 50% AG']);
  });
});
