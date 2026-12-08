import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../src/common/csv.js';
import { addDays, todayInZurich } from '../src/common/dates.js';
import { E, I, ORIGIN, USERS, login, ownerClient, resetDatabase, startApp } from './helpers.js';

let app: INestApplication;
let activeProjectId: string;

beforeAll(async () => {
  await resetDatabase();
  app = await startApp();
  const prisma = ownerClient();
  const energy = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-energie' } });
  activeProjectId = (await prisma.project.findFirstOrThrow({ where: { tenantId: energy.id, status: 'active' } })).id;
  await prisma.$disconnect();
});
afterAll(async () => app?.close());

const BOM = String.fromCharCode(0xfeff);
const BOM_START = new RegExp(`^${BOM}`);
const lines = (text: string) => text.replace(BOM_START, '').trimEnd().split('\r\n');
const range = () => ({ from: addDays(todayInZurich(), -60), to: todayInZurich() });

describe('CSV-Grundlagen', () => {
  it('trennt mit Semikolon, maskiert Sonderzeichen und schützt vor Formeln', () => {
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('Sagt "Hallo"')).toBe('"Sagt ""Hallo"""');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+41 31 000 00 00')).toBe("'+41 31 000 00 00");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell(-1.5)).toBe('-1.5');
    expect(csvCell(null)).toBe('');
    const csv = toCsv(['A', 'B'], [['x', 1]]);
    expect(csv.startsWith(BOM + 'A;B\r\n')).toBe(true);
  });
});

describe('Export Zeiterfassung', () => {
  it('exportiert eigene Zeiten als CSV mit Schutz gegen Formeln und protokolliert', async () => {
    const member = await login(app, USERS.energyMember);
    await member
      .post(`${E}/time-entries`)
      .set('Origin', ORIGIN)
      .send({ projectId: activeProjectId, date: todayInZurich(), minutes: 30, description: '=HYPERLINK("http://x.example")' })
      .expect(201);
    const res = await member.get(`${E}/time-entries/export`).query(range()).expect(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="zeiterfassung_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers['cache-control']).toBe('no-store');
    const [header, ...rows] = lines(res.text);
    expect(header).toBe(
      'Datum;Person;Projektnummer;Projekt;Auftragsnummer;Auftrag;Tätigkeit;Dauer (h:mm);Stunden;Status;Geprüft von;Geprüft am',
    );
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((r) => r.split(';')[1] === 'Marco Brunner (Demo)')).toBe(true);
    const injected = rows.find((r) => r.includes('HYPERLINK'))!;
    expect(injected).toContain(`"'=HYPERLINK(""http://x.example"")"`);
    expect(injected).toContain(';0:30;0.50;Entwurf;');

    const admin = await login(app, USERS.energyAdmin);
    const audit = await admin.get(`${E}/audit-events`).expect(200);
    expect(audit.body.items.map((a: { action: string }) => a.action)).toContain('time.export');
  });

  it('verlangt Rechte für alle Personen und einen gültigen Zeitraum', async () => {
    const member = await login(app, USERS.energyMember);
    await member
      .get(`${E}/time-entries/export`)
      .query({ ...range(), scope: 'all' })
      .expect(403);
    await member.get(`${E}/time-entries/export`).query({ from: todayInZurich() }).expect(400);
    const tooLong = await member.get(`${E}/time-entries/export`).query({ from: '2025-01-01', to: '2026-06-01' }).expect(400);
    expect(tooLong.body.fields.to).toBe('Höchstens 366 Tage exportieren');
    const admin = await login(app, USERS.energyAdmin);
    await admin
      .get(`${E}/time-entries/export`)
      .query({ ...range(), scope: 'all' })
      .expect(200);
    // Lesezugriff hat keine Zeiterfassung
    const viewer = await login(app, USERS.energyViewer);
    await viewer.get(`${E}/time-entries/export`).query(range()).expect(403);
  });
});

describe('Export Instandhaltung', () => {
  it('exportiert gefilterte Aufträge des eigenen Mandanten', async () => {
    const viewer = await login(app, USERS.energyViewer);
    const done = await viewer.get(`${E}/maintenance-orders/export`).query({ status: 'done' }).expect(200);
    const [header, ...rows] = lines(done.text);
    expect(header!.split(';').slice(0, 5)).toEqual(['Nummer', 'Titel', 'Art', 'Priorität', 'Status']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('IH-000004;Reinigung PV-Module (Demo);Wartung;Tief;Abgeschlossen;');
    expect(rows[0]).toContain('Module gereinigt, keine Schäden festgestellt.');
    const overdue = await viewer.get(`${E}/maintenance-orders/export`).query({ overdue: 'true' }).expect(200);
    expect(
      lines(overdue.text)
        .slice(1)
        .map((r) => r.split(';')[6]),
    ).toEqual(['ja']);
    // Anderer Mandant ohne Modul
    const ivo = await login(app, USERS.engineeringAdmin);
    expect((await ivo.get(`${I}/maintenance-orders/export`).expect(403)).body.code).toBe('MODULE_DISABLED');
  });
});
