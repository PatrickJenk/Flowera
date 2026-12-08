import { describe, expect, it } from 'vitest';
import {
  brandColorSchema,
  contrastWithWhite,
  createContactSchema,
  createProjectSchema,
  createTenantSchema,
  createTimeEntrySchema,
  addDaysIso,
  createMaintenancePlanSchema,
  formatInterval,
  formatMinutes,
  nextOccurrenceAfter,
  occurrence,
  parseAssetStatus,
  parseAssetType,
  parseCsv,
  parseDuration,
  parseSwissDate,
  timeEntryTargetLabel,
  updateProjectSchema,
  updateTimeEntrySchema,
} from './index.js';

describe('brandColorSchema', () => {
  it('verlangt WCAG AA Kontrast zu Weiss', () => {
    expect(contrastWithWhite('#0F766E')).toBeGreaterThan(4.5);
    expect(brandColorSchema.safeParse('#0f766e')).toEqual({ success: true, data: '#0F766E' });
    // Flowera Teal #0D9488 erreicht mit weisser Schrift nur ca. 3.7:1
    expect(brandColorSchema.safeParse('#0D9488').success).toBe(false);
    expect(brandColorSchema.safeParse('red').success).toBe(false);
  });
});

describe('createTenantSchema', () => {
  it('normalisiert und validiert', () => {
    const parsed = createTenantSchema.parse({
      name: ' Muster AG ',
      slug: 'muster-ag',
      templateKey: 'energy',
      admin: { email: ' Admin@Muster.Example ', displayName: 'Ada Admin' },
    });
    expect(parsed).toMatchObject({ name: 'Muster AG', brandColor: '#0F766E', admin: { email: 'admin@muster.example' } });
    expect(createTenantSchema.safeParse({ ...parsed, slug: 'Muster AG' }).success).toBe(false);
  });
});

describe('createContactSchema', () => {
  it('wandelt leere Felder in null um und prüft Formate', () => {
    expect(createContactSchema.parse({ type: 'person', name: 'Eva', email: '', city: '' })).toMatchObject({
      email: null,
      city: null,
      country: 'CH',
    });
    const bad = createContactSchema.safeParse({ type: 'person', name: '', email: 'x', phone: 'abc' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((i) => i.path[0]).sort()).toEqual(['email', 'name', 'phone']);
  });
});

describe('Projekte und Zeiterfassung', () => {
  it('prüft Projektlaufzeit und Nummer', () => {
    expect(createProjectSchema.safeParse({ number: 'P-1', name: 'X', startDate: '2026-02-01', endDate: '2026-01-31' }).success).toBe(false);
    expect(createProjectSchema.safeParse({ number: 'P 1', name: 'X' }).success).toBe(false);
    const ok = createProjectSchema.parse({ number: 'P-2026/01', name: 'Netz', startDate: '', endDate: '2026-03-01' });
    expect(ok).toMatchObject({ status: 'planned', startDate: null, endDate: '2026-03-01' });
    expect(updateProjectSchema.parse({ name: 'Y' })).toEqual({ name: 'Y' });
  });
  it('liest Dauer in Schweizer Schreibweisen', () => {
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('1,5')).toBe(90);
    expect(parseDuration('2.25h')).toBe(135);
    expect(parseDuration('45m')).toBe(45);
    expect(parseDuration('abc')).toBeNull();
    expect(formatMinutes(605)).toBe('10:05');
  });
  it('begrenzt Dauer und Datum', () => {
    const base = { projectId: '7d1f4c0e-0b3a-4c55-9f1e-2a3b4c5d6e7f', date: '2026-12-01', description: 'Montage' };
    expect(createTimeEntrySchema.safeParse({ ...base, minutes: 0 }).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, minutes: 1441 }).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, minutes: 1.5 }).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, date: '01.12.2026', minutes: 60 }).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, minutes: 60 }).success).toBe(true);
  });

  it('verlangt genau ein Buchungsziel: Projekt oder Auftrag', () => {
    const id = '7d1f4c0e-0b3a-4c55-9f1e-2a3b4c5d6e7f';
    const base = { date: '2026-12-01', minutes: 60, description: 'Montage' };
    expect(createTimeEntrySchema.safeParse(base).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, projectId: id, maintenanceOrderId: id }).success).toBe(false);
    expect(createTimeEntrySchema.safeParse({ ...base, maintenanceOrderId: id }).success).toBe(true);
    expect(updateTimeEntrySchema.safeParse({ minutes: 30 }).success).toBe(true);
    expect(updateTimeEntrySchema.safeParse({ projectId: id, maintenanceOrderId: id }).success).toBe(false);
    expect(timeEntryTargetLabel({ project: null, maintenanceOrder: { id, number: 'IH-000004', title: 'Inspektion' } })).toBe(
      'IH-000004 · Inspektion',
    );
  });
});

describe('Wartungspläne', () => {
  it('rechnet Monate und Jahre ab dem Startdatum ohne Verrutschen am Monatsende', () => {
    expect([0, 1, 2, 3].map((n) => occurrence('2026-01-31', 1, 'month', n))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(occurrence('2028-02-29', 1, 'year', 1)).toBe('2029-02-28');
    expect(occurrence('2028-02-29', 1, 'year', 4)).toBe('2032-02-29');
    expect(occurrence('2026-11-15', 3, 'month', 1)).toBe('2027-02-15');
    expect(occurrence('2026-12-28', 2, 'week', 1)).toBe('2027-01-11');
  });
  it('findet die nächste Fälligkeit nach einem Datum', () => {
    expect(nextOccurrenceAfter('2026-01-31', 1, 'month', '2026-01-31')).toBe('2026-02-28');
    expect(nextOccurrenceAfter('2026-01-31', 1, 'month', '2026-03-01')).toBe('2026-03-31');
    expect(nextOccurrenceAfter('2026-05-01', 1, 'year', '2026-01-01')).toBe('2026-05-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('validiert Intervall und Vorlauf und formatiert das Intervall', () => {
    const base = {
      title: 'X',
      type: 'inspection',
      assetId: '7d3c4a52-9a55-4c55-9a55-1d2f3a4b5c6d',
      intervalUnit: 'month',
      startDate: '2026-01-01',
    };
    expect(createMaintenancePlanSchema.parse({ ...base, intervalValue: '3' })).toMatchObject({
      intervalValue: 3,
      leadDays: 14,
      priority: 'normal',
    });
    expect(createMaintenancePlanSchema.safeParse({ ...base, intervalValue: 0 }).success).toBe(false);
    expect(createMaintenancePlanSchema.safeParse({ ...base, intervalValue: 1, leadDays: 400 }).success).toBe(false);
    expect(formatInterval(1, 'year')).toBe('jedes Jahr');
    expect(formatInterval(3, 'month')).toBe('alle 3 Monate');
  });
});

describe('Anlagen-Import', () => {
  it('liest CSV mit Semikolon oder Komma, Anführungszeichen, BOM und Zeilennummern', () => {
    const bom = String.fromCharCode(0xfeff);
    const text = `${bom}Nummer;Name\r\nA-1;"Station; ""Nord"""\r\n\r\nA-2;"zwei${String.fromCharCode(10)}Zeilen"\r\nA-3;x`;
    expect(parseCsv(text)).toEqual([
      { line: 1, cells: ['Nummer', 'Name'] },
      { line: 2, cells: ['A-1', 'Station; "Nord"'] },
      { line: 4, cells: ['A-2', `zwei${String.fromCharCode(10)}Zeilen`] },
      { line: 6, cells: ['A-3', 'x'] },
    ]);
    expect(parseCsv('Nummer,Name,Typ\nB-1,Kabel Nord,cable')).toEqual([
      { line: 1, cells: ['Nummer', 'Name', 'Typ'] },
      { line: 2, cells: ['B-1', 'Kabel Nord', 'cable'] },
    ]);
  });

  it('erkennt Typ, Status und Datum in Schweizer Schreibweise', () => {
    expect(parseAssetType('Trafostation')).toBe('transformer_station');
    expect(parseAssetType('transformer_station')).toBe('transformer_station');
    expect(parseAssetType('pv-anlage')).toBe('pv_plant');
    expect(parseAssetType('Rakete')).toBeNull();
    expect(parseAssetStatus('')).toBe('in_operation');
    expect(parseAssetStatus('ausser betrieb')).toBe('out_of_service');
    expect(parseAssetStatus('kaputt')).toBeNull();
    expect(parseSwissDate('1.3.2021')).toBe('2021-03-01');
    expect(parseSwissDate('2021-03-01')).toBe('2021-03-01');
    expect(parseSwissDate('')).toBeNull();
    expect(parseSwissDate('31.02.2024')).toBeUndefined();
    expect(parseSwissDate('März 2021')).toBeUndefined();
  });
});
