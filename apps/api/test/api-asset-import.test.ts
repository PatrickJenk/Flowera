import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { E, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let energyTenantId: string;

const HEADER = 'Nummer;Name;Typ;Status;Übergeordnete Nummer;Ort;Breite;Länge;Inbetriebnahme';
const csv = (...lines: string[]) => `${String.fromCharCode(0xfeff)}${[HEADER, ...lines].join('\r\n')}\r\n`;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  const engineering = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-ingenieure' } });
  energyTenantId = energy.id;
  await prisma.asset.create({ data: { tenantId: engineering.id, number: 'ING-IMP', name: 'Fremd', type: 'other' } });
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

describe('Anlagen-Import (ADR 0016)', () => {
  it('prüft zuerst, importiert dann alles mit Hierarchie und Audit', async () => {
    const admin = await login(app, USERS.energyAdmin);
    // Unteranlage steht vor ihrer übergeordneten Anlage; Bezeichnungen und Schlüssel gemischt.
    const file = csv(
      'TS-900.T1;Transformator T1;Transformator;In Betrieb;TS-900;;;;',
      'TS-900;"Trafostation Bahnhof; Nord";transformer_station;geplant;UW-01;Musterdorf;46,95;7,44;01.03.2021',
      'TS-901;Trafostation Kirche;Trafostation;;UW-01;;;;2020-05-17',
    );
    const preview = await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: file }).expect(200);
    expect(preview.body).toMatchObject({ valid: true, created: 0, fileErrors: [] });
    expect(preview.body.rows.map((r: { line: number; number: string }) => [r.line, r.number])).toEqual([
      [2, 'TS-900.T1'],
      [3, 'TS-900'],
      [4, 'TS-901'],
    ]);
    expect((await admin.get(`${E}/assets`).query({ q: 'TS-900' }).expect(200)).body.total).toBe(0);

    const done = await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: file, dryRun: false }).expect(200);
    expect(done.body).toMatchObject({ valid: true, created: 3 });
    const list = await admin.get(`${E}/assets`).query({ q: 'TS-90' }).expect(200);
    const byNumber = new Map(list.body.items.map((a: { number: string }) => [a.number, a]));
    expect(byNumber.get('TS-900')).toMatchObject({
      name: 'Trafostation Bahnhof; Nord',
      status: 'planned',
      latitude: 46.95,
      longitude: 7.44,
      commissionedOn: '2021-03-01',
    });
    expect(byNumber.get('TS-900.T1')).toMatchObject({ type: 'transformer', status: 'in_operation', parent: { number: 'TS-900' } });
    expect(byNumber.get('TS-901')).toMatchObject({ parent: { number: 'UW-01' }, commissionedOn: '2020-05-17' });
    const audit = await admin.get(`${E}/audit-events`).expect(200);
    expect(audit.body.items.find((a: { action: string }) => a.action === 'asset.import')).toMatchObject({
      objectType: 'asset',
      result: 'success',
    });
  });

  it('meldet Fehler pro Zeile und speichert dann nichts', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const file = csv(
      'IMP-1;Gut;Kabel;;;;;;',
      'IMP-2;Typ falsch;Rakete;;;;;;',
      'IMP-1;Doppelt;Kabel;;;;;;',
      'UW-01;Vergeben;Kabel;;;;;;',
      'IMP-3;Ohne Eltern;Kabel;;GIBT-ES-NICHT;;;;',
      'IMP-4;Fremd;Kabel;;ING-IMP;;;;',
      'IMP-5;Zyklus A;Kabel;;IMP-6;;;;',
      'IMP-6;Zyklus B;Kabel;;IMP-5;;;;',
      'IMP-7;Koordinate;Kabel;;;;95;7;',
      'IMP-8;Datum;Kabel;;;;;;31.02.2024',
      'IMP-9;Status;Kabel;kaputt;;;;;',
      ';Ohne Nummer;Kabel;;;;;;',
    );
    const res = await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: file, dryRun: false }).expect(200);
    expect(res.body).toMatchObject({ valid: false, created: 0 });
    const errors = Object.fromEntries(res.body.rows.map((r: { line: number; errors: string[] }) => [r.line, r.errors]));
    expect(errors[2]).toEqual([]);
    expect(errors[3]).toEqual(['Typ «Rakete» ist unbekannt']);
    expect(errors[4]).toEqual(['Nummer IMP-1 kommt in der Datei mehrfach vor']);
    expect(errors[5]).toEqual(['Nummer UW-01 ist bereits vergeben']);
    expect(errors[6]).toEqual(['Übergeordnete Anlage GIBT-ES-NICHT nicht gefunden']);
    expect(errors[7]).toEqual(['Übergeordnete Anlage ING-IMP nicht gefunden']);
    expect(errors[8]).toEqual(['Zyklische Zuordnung der übergeordneten Anlagen']);
    expect(errors[9]).toEqual(['Zyklische Zuordnung der übergeordneten Anlagen']);
    expect(errors[10]).toEqual(['Breite: Breite zwischen -90 und 90']);
    expect(errors[11]).toEqual(['Inbetriebnahme: Datum als TT.MM.JJJJ angeben']);
    expect(errors[12]).toEqual(['Status «kaputt» ist unbekannt']);
    expect(errors[13]).toEqual(['Nummer: Anlagennummer ist erforderlich']);
    expect((await admin.get(`${E}/assets`).query({ q: 'IMP-1' }).expect(200)).body.total).toBe(0);
  });

  it('prüft Kopfzeile, Tiefe, Rechte und Modulsperre', async () => {
    const admin = await login(app, USERS.energyAdmin);
    const header = await admin
      .post(`${E}/assets/import`)
      .set('Origin', ORIGIN)
      .send({ csv: 'Nummer,Bezeichnung,Typ\nX-1,Test,Kabel\n' })
      .expect(200);
    expect(header.body).toMatchObject({ valid: false, rows: [] });
    expect(header.body.fileErrors).toEqual(['Unbekannte Spalte «Bezeichnung»', 'Pflichtspalte «Name» fehlt']);
    expect((await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: HEADER }).expect(200)).body.fileErrors).toEqual([
      'Die Datei enthält keine Anlagen',
    ]);

    // TS-101.T1 liegt auf Ebene 3: fünf weitere Ebenen sind erlaubt, die sechste nicht.
    const chain = ['TS-101.T1', 'D-4', 'D-5', 'D-6', 'D-7', 'D-8', 'D-9'];
    const deep = csv(...chain.slice(1).map((n, i) => `${n};Ebene;Sonstige;;${chain[i]};;;;`));
    const depth = await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: deep }).expect(200);
    expect(depth.body.rows.filter((r: { errors: string[] }) => r.errors.length > 0).map((r: { number: string }) => r.number)).toEqual([
      'D-9',
    ]);
    expect(depth.body.rows.at(-1).errors).toEqual(['Die Hierarchie darf höchstens 8 Ebenen haben']);

    const member = await login(app, USERS.energyViewer);
    await member
      .post(`${E}/assets/import`)
      .set('Origin', ORIGIN)
      .send({ csv: csv('V-1;X;Kabel;;;;;;') })
      .expect(403);
    await admin
      .post(`${E}/assets/import`)
      .send({ csv: csv('V-1;X;Kabel;;;;;;') })
      .expect(403);
    await admin.post(`${E}/assets/import`).set('Origin', ORIGIN).send({ csv: '' }).expect(400);

    const studio = await login(app, USERS.studio);
    const toggle = (enabled: boolean) =>
      studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/assets`).set('Origin', ORIGIN).send({ enabled }).expect(204);
    // Anlagen sind Voraussetzung der Instandhaltung: zuerst diese sperren.
    const maintenance = (enabled: boolean) =>
      studio.put(`/api/v1/studio/tenants/${energyTenantId}/modules/maintenance`).set('Origin', ORIGIN).send({ enabled }).expect(204);
    await maintenance(false);
    await toggle(false);
    try {
      const locked = await admin
        .post(`${E}/assets/import`)
        .set('Origin', ORIGIN)
        .send({ csv: csv('V-1;X;Kabel;;;;;;') })
        .expect(403);
      expect(locked.body.code).toBe('MODULE_DISABLED');
    } finally {
      await toggle(true);
      await maintenance(true);
    }
  });
});
