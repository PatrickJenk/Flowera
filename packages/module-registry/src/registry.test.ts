import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODULES, ModuleRegistry, ModuleRegistryError, TEMPLATES, hasPermission, registry, validateRegistry } from './index.js';
import type { ModuleManifest } from './types.js';

const m = (key: string, dependencies: string[] = [], status: 'available' | 'planned' = 'available'): ModuleManifest => ({
  key,
  name: key,
  description: '',
  version: '1.0.0',
  category: 'business',
  status,
  dependencies,
  permissions: [],
  navigation: [],
  apiRoutes: [],
  dataModels: [],
});

describe('validateRegistry', () => {
  it('akzeptiert die ausgelieferte Registry', () => {
    expect(() => validateRegistry(MODULES, TEMPLATES)).not.toThrow();
  });
  it('erkennt Zyklen', () => {
    expect(() => validateRegistry([m('a', ['b']), m('b', ['c']), m('c', ['a'])])).toThrow(/Zyklische.*a -> b -> c -> a/);
  });
  it('erkennt Selbstabhängigkeit', () => {
    expect(() => validateRegistry([m('a', ['a'])])).toThrow(ModuleRegistryError);
  });
  it('erkennt unbekannte Abhängigkeiten und doppelte Schlüssel', () => {
    expect(() => validateRegistry([m('a', ['x'])])).toThrow(/unbekanntem Modul x/);
    expect(() => validateRegistry([m('a'), m('a')])).toThrow(/Doppelter/);
  });
  it('verbietet Berechtigungen ausserhalb des Modul-Namensraums', () => {
    const bad = { ...m('a'), permissions: [{ key: 'b.read', label: 'x' }] };
    expect(() => validateRegistry([bad])).toThrow(/gehört nicht/);
  });
  it('verbietet verfügbare Module mit geplanten Abhängigkeiten', () => {
    expect(() => validateRegistry([m('a', ['b']), m('b', [], 'planned')])).toThrow(/geplantem Modul/);
  });
});

describe('checkModuleSet', () => {
  const r = new ModuleRegistry([m('core-x'), m('base'), m('child', ['base']), m('later', [], 'planned')], []);
  it('akzeptiert vollständige Mengen und meldet alle Probleme', () => {
    expect(r.checkModuleSet(['base', 'child'])).toEqual({ ok: true });
    expect(r.checkModuleSet([])).toEqual({ ok: true });
    expect(r.checkModuleSet(['child', 'later', 'x'])).toEqual({
      ok: false,
      problems: [
        { module: 'child', reason: 'missing-dependencies', modules: ['base'] },
        { module: 'later', reason: 'planned', modules: ['later'] },
        { module: 'x', reason: 'unknown', modules: ['x'] },
      ],
    });
    expect(registry.checkModuleSet(['core'])).toMatchObject({ ok: false, problems: [{ reason: 'core' }] });
    expect(registry.checkModuleSet(['contacts', 'projects', 'time'])).toEqual({ ok: true });
  });
});

describe('Aktivierung', () => {
  const r = new ModuleRegistry([m('base'), m('child', ['base']), m('grandchild', ['child']), m('later', [], 'planned')], []);
  it('verlangt aktive Abhängigkeiten', () => {
    expect(r.canEnable('child', [])).toEqual({ ok: false, reason: 'missing-dependencies', modules: ['base'] });
    expect(r.canEnable('child', ['base'])).toEqual({ ok: true });
  });
  it('verhindert Deaktivierung mit aktiven abhängigen Modulen', () => {
    expect(r.canDisable('base', ['base', 'child'])).toEqual({ ok: false, reason: 'has-dependents', modules: ['child'] });
    expect(r.canDisable('child', ['base', 'child'])).toEqual({ ok: true });
  });
  it('lehnt geplante und unbekannte Module ab', () => {
    expect(r.canEnable('later', [])).toMatchObject({ ok: false, reason: 'planned' });
    expect(r.canEnable('nope', [])).toMatchObject({ ok: false, reason: 'unknown' });
  });
});

describe('Branchenvorlagen', () => {
  it('stimmen mit docs/Branchenvorlagen.json überein', () => {
    const doc = JSON.parse(readFileSync(new URL('../../../docs/Branchenvorlagen.json', import.meta.url), 'utf8')) as {
      modules: Record<string, string[]>;
      templates: Record<string, string[]>;
    };
    for (const [key, deps] of Object.entries(doc.modules)) expect(registry.get(key)?.dependencies).toEqual(deps);
    for (const [key, modules] of Object.entries(doc.templates)) expect(registry.template(key)?.modules).toEqual(modules);
  });
  it('aktiviert nur verfügbare Module und meldet geplante', () => {
    expect(registry.resolveTemplate('energy')).toEqual({
      enable: ['contacts', 'projects', 'time', 'tasks', 'assets', 'maintenance'],
      planned: [],
    });
  });
});

describe('Berechtigungen und Navigation', () => {
  it('ordnet Berechtigungen ihrem Modul zu', () => {
    expect(registry.moduleOfPermission('contacts.read')).toBe('contacts');
    expect(registry.moduleOfPermission('core.members.read')).toBe('core');
    expect(registry.moduleOfPermission('unknown.read')).toBeUndefined();
  });
  it('filtert Navigation nach aktiven Modulen und Berechtigungen', () => {
    expect(registry.navigation([], ['*'])).toEqual([]);
    expect(registry.navigation(['contacts'], [])).toEqual([]);
    expect(registry.navigation(['contacts'], ['contacts.read']).map((n) => n.path)).toEqual(['kontakte']);
  });
  it('wertet * nur als Vollzugriff', () => {
    expect(hasPermission(['*'], 'contacts.read')).toBe(true);
    expect(hasPermission(['contacts.*'], 'contacts.read')).toBe(false);
  });
});
