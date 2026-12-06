export type ModuleCategory = 'core' | 'business' | 'energy';
export type ModuleStatus = 'available' | 'planned';

export interface PermissionDefinition {
  /** Immer `<modulKey>.<bereich>.<aktion>` oder `<modulKey>.<aktion>`. */
  key: string;
  label: string;
}

export interface ModuleManifest {
  key: string;
  name: string;
  description: string;
  version: string;
  category: ModuleCategory;
  /** `planned`: in Planung, kann noch nicht aktiviert werden. */
  status: ModuleStatus;
  /** Kernmodule sind immer aktiv und nicht abschaltbar. */
  alwaysEnabled?: boolean;
  dependencies: string[];
  permissions: PermissionDefinition[];
  navigation: Array<{ label: string; path: string; icon: string; permission: string }>;
  /** Präfixe der REST Routen unter `/api/v1/t/:slug/`. */
  apiRoutes: string[];
  /** Prisma Modelle dieses Moduls. */
  dataModels: string[];
}

export interface IndustryTemplate {
  key: string;
  name: string;
  version: string;
  modules: string[];
}
