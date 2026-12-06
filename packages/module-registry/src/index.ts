import { MODULES, TEMPLATES } from './manifests.js';
import { ModuleRegistry } from './registry.js';

export * from './types.js';
export * from './registry.js';
export { MODULES, TEMPLATES };

/** Zentrale Registry, validiert beim Laden. */
export const registry = new ModuleRegistry(MODULES, TEMPLATES);
