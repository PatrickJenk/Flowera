import { describe, expect, it } from 'vitest';
import {
  brandColorSchema,
  contrastWithWhite,
  createContactSchema,
  createProjectSchema,
  createTenantSchema,
  createTimeEntrySchema,
  formatMinutes,
  parseDuration,
  updateProjectSchema,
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
});
