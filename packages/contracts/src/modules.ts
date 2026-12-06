import { z } from 'zod';

export const moduleToggleSchema = z.object({ enabled: z.boolean() });
export type ModuleToggleInput = z.infer<typeof moduleToggleSchema>;

export interface NavigationItem {
  moduleKey: string;
  label: string;
  path: string;
  icon: string;
}

export interface TenantModuleState {
  key: string;
  name: string;
  description: string;
  category: string;
  version: string;
  status: 'available' | 'planned';
  dependencies: string[];
  enabled: boolean;
}
