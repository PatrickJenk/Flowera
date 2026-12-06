import type { IndustryTemplate, ModuleManifest } from './types.js';

export class ModuleRegistryError extends Error {}

/** Prüft Eindeutigkeit, Abhängigkeiten, Zyklen und Berechtigungsnamen. */
export function validateRegistry(modules: readonly ModuleManifest[], templates: readonly IndustryTemplate[] = []): void {
  const keys = new Set<string>();
  const permissionKeys = new Set<string>();
  for (const module of modules) {
    if (!/^[a-z][a-z0-9-]*$/.test(module.key)) throw new ModuleRegistryError(`Ungültiger Modulschlüssel: ${module.key}`);
    if (keys.has(module.key)) throw new ModuleRegistryError(`Doppelter Modulschlüssel: ${module.key}`);
    keys.add(module.key);
    for (const permission of module.permissions) {
      if (!permission.key.startsWith(`${module.key}.`)) {
        throw new ModuleRegistryError(`Berechtigung ${permission.key} gehört nicht zu Modul ${module.key}`);
      }
      if (permissionKeys.has(permission.key)) throw new ModuleRegistryError(`Doppelte Berechtigung: ${permission.key}`);
      permissionKeys.add(permission.key);
    }
    for (const item of module.navigation) {
      if (!module.permissions.some((p) => p.key === item.permission)) {
        throw new ModuleRegistryError(`Navigation ${item.path} verweist auf unbekannte Berechtigung ${item.permission}`);
      }
    }
  }
  const byKey = new Map(modules.map((m) => [m.key, m]));
  for (const module of modules) {
    for (const dependency of module.dependencies) {
      const target = byKey.get(dependency);
      if (!target) throw new ModuleRegistryError(`Modul ${module.key} hängt von unbekanntem Modul ${dependency} ab`);
      if (module.status === 'available' && target.status !== 'available') {
        throw new ModuleRegistryError(`Verfügbares Modul ${module.key} hängt von geplantem Modul ${dependency} ab`);
      }
    }
  }
  // Zyklenerkennung per Tiefensuche
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (key: string, path: string[]): void => {
    if (state.get(key) === 'done') return;
    if (state.get(key) === 'visiting') {
      throw new ModuleRegistryError(`Zyklische Modulabhängigkeit: ${[...path, key].join(' -> ')}`);
    }
    state.set(key, 'visiting');
    for (const dependency of byKey.get(key)?.dependencies ?? []) visit(dependency, [...path, key]);
    state.set(key, 'done');
  };
  for (const module of modules) visit(module.key, []);

  for (const template of templates) {
    for (const key of template.modules) {
      if (!byKey.has(key)) throw new ModuleRegistryError(`Vorlage ${template.key} enthält unbekanntes Modul ${key}`);
    }
  }
}

export type ActivationReason = 'unknown' | 'planned' | 'core' | 'missing-dependencies' | 'has-dependents';
export type ActivationCheck = { ok: true } | { ok: false; reason: ActivationReason; modules: string[] };

export class ModuleRegistry {
  private readonly byKey: Map<string, ModuleManifest>;
  private readonly permissionOwner = new Map<string, string>();

  constructor(
    readonly modules: readonly ModuleManifest[],
    readonly templates: readonly IndustryTemplate[],
  ) {
    validateRegistry(modules, templates);
    this.byKey = new Map(modules.map((m) => [m.key, m]));
    for (const module of modules) for (const p of module.permissions) this.permissionOwner.set(p.key, module.key);
  }

  get(key: string): ModuleManifest | undefined {
    return this.byKey.get(key);
  }

  template(key: string): IndustryTemplate | undefined {
    return this.templates.find((t) => t.key === key);
  }

  /** Modul, zu dem eine Berechtigung gehört. */
  moduleOfPermission(permission: string): string | undefined {
    return this.permissionOwner.get(permission);
  }

  allPermissionKeys(): string[] {
    return [...this.permissionOwner.keys()];
  }

  /** Effektiv aktive Module: Kernmodule plus aktivierte verfügbare Module. */
  effectiveModules(enabled: Iterable<string>): Set<string> {
    const result = new Set(this.modules.filter((m) => m.alwaysEnabled).map((m) => m.key));
    for (const key of enabled) if (this.byKey.get(key)?.status === 'available') result.add(key);
    return result;
  }

  canEnable(key: string, enabled: Iterable<string>): ActivationCheck {
    const module = this.byKey.get(key);
    if (!module) return { ok: false, reason: 'unknown', modules: [key] };
    if (module.alwaysEnabled) return { ok: false, reason: 'core', modules: [key] };
    if (module.status !== 'available') return { ok: false, reason: 'planned', modules: [key] };
    const active = this.effectiveModules(enabled);
    const missing = module.dependencies.filter((d) => !active.has(d));
    return missing.length ? { ok: false, reason: 'missing-dependencies', modules: missing } : { ok: true };
  }

  canDisable(key: string, enabled: Iterable<string>): ActivationCheck {
    const module = this.byKey.get(key);
    if (!module) return { ok: false, reason: 'unknown', modules: [key] };
    if (module.alwaysEnabled) return { ok: false, reason: 'core', modules: [key] };
    const active = this.effectiveModules(enabled);
    const dependents = this.modules.filter((m) => active.has(m.key) && m.dependencies.includes(key)).map((m) => m.key);
    return dependents.length ? { ok: false, reason: 'has-dependents', modules: dependents } : { ok: true };
  }

  /**
   * Prüft eine vollständige Menge aktiver Module (z. B. eine Konfigurationsversion).
   * Kernmodule gehören nicht in die Menge, sie sind immer aktiv.
   */
  checkModuleSet(
    keys: Iterable<string>,
  ): { ok: true } | { ok: false; problems: Array<{ module: string; reason: ActivationReason; modules: string[] }> } {
    const set = new Set(keys);
    const active = this.effectiveModules(set);
    const problems: Array<{ module: string; reason: ActivationReason; modules: string[] }> = [];
    for (const key of [...set].sort()) {
      const module = this.byKey.get(key);
      if (!module) problems.push({ module: key, reason: 'unknown', modules: [key] });
      else if (module.alwaysEnabled) problems.push({ module: key, reason: 'core', modules: [key] });
      else if (module.status !== 'available') problems.push({ module: key, reason: 'planned', modules: [key] });
      else {
        const missing = module.dependencies.filter((d) => !active.has(d));
        if (missing.length) problems.push({ module: key, reason: 'missing-dependencies', modules: missing });
      }
    }
    return problems.length ? { ok: false, problems } : { ok: true };
  }

  /** Module einer Vorlage in Abhängigkeitsreihenfolge, aufgeteilt nach verfügbar und geplant. */
  resolveTemplate(templateKey: string): { enable: string[]; planned: string[] } {
    const template = this.template(templateKey);
    if (!template) throw new ModuleRegistryError(`Unbekannte Vorlage: ${templateKey}`);
    const ordered: string[] = [];
    const add = (key: string): void => {
      if (ordered.includes(key)) return;
      for (const d of this.byKey.get(key)?.dependencies ?? []) add(d);
      ordered.push(key);
    };
    template.modules.forEach(add);
    const enable: string[] = [];
    const planned: string[] = [];
    for (const key of ordered) {
      const module = this.byKey.get(key);
      if (!module || module.alwaysEnabled) continue;
      // Ein verfügbares Modul wird nur aktiviert, wenn alle Abhängigkeiten aktiviert werden.
      if (module.status === 'available' && module.dependencies.every((d) => enable.includes(d))) enable.push(key);
      else planned.push(key);
    }
    return { enable, planned };
  }

  /** Navigation für aktive Module, gefiltert nach Berechtigungen. */
  navigation(enabled: Iterable<string>, permissions: readonly string[]) {
    const active = this.effectiveModules(enabled);
    return this.modules
      .filter((m) => active.has(m.key))
      .flatMap((m) =>
        m.navigation
          .filter((item) => hasPermission(permissions, item.permission))
          .map((item) => ({ moduleKey: m.key, label: item.label, path: item.path, icon: item.icon })),
      );
  }
}

export const ALL_PERMISSIONS = '*';

/** `*` steht ausschliesslich für die System-Administratorrolle. */
export function hasPermission(granted: readonly string[], permission: string): boolean {
  return granted.includes(ALL_PERMISSIONS) || granted.includes(permission);
}

/** Löst `*` gegen die Registry auf. */
export function expandPermissions(granted: readonly string[], all: readonly string[]): string[] {
  return granted.includes(ALL_PERMISSIONS) ? [...all] : granted.filter((p) => all.includes(p));
}
