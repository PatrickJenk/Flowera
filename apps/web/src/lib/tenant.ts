import 'server-only';
import type { Me, TenantContextInfo } from '@flowera/contracts';
import { registry } from '@flowera/module-registry';
import { cache } from 'react';
import { apiGet } from './server-api';

/** Pro Request zwischengespeichert, damit Layout und Seite denselben Kontext nutzen. */
export const getTenantContext = cache((slug: string) => apiGet<TenantContextInfo>(`/t/${encodeURIComponent(slug)}/context`));
export const getMe = cache(() => apiGet<Me>('/auth/me'));

export const can = (ctx: TenantContextInfo, permission: string) => ctx.permissions.includes(permission);

/** Meldung für eine fehlende Berechtigung: deaktiviertes Modul oder fehlendes Recht der Rolle. */
export function deniedMessage(ctx: TenantContextInfo, permission: string): string | undefined {
  const moduleKey = registry.moduleOfPermission(permission);
  return moduleKey && !ctx.enabledModules.includes(moduleKey) ? 'Dieses Modul ist für Ihr Unternehmen nicht aktiviert' : undefined;
}
