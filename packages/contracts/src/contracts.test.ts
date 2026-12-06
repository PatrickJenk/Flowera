import { describe, expect, it } from 'vitest';
import { brandColorSchema, contrastWithWhite, createContactSchema, createTenantSchema } from './index.js';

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
