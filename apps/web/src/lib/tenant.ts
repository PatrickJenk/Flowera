import 'server-only';
import type { Me, TenantContextInfo } from '@flowera/contracts';
import { cache } from 'react';
import { apiGet } from './server-api';

/** Pro Request zwischengespeichert, damit Layout und Seite denselben Kontext nutzen. */
export const getTenantContext = cache((slug: string) => apiGet<TenantContextInfo>(`/t/${encodeURIComponent(slug)}/context`));
export const getMe = cache(() => apiGet<Me>('/auth/me'));

export const can = (ctx: TenantContextInfo, permission: string) => ctx.permissions.includes(permission);
