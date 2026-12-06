import { z } from 'zod';
import { brandColorSchema, uuidSchema } from './common.js';

/** Versionierte Mandantenkonfiguration (ohne Betriebsstatus wie «gesperrt»). */
export const tenantConfigSchema = z.object({
  name: z.string().trim().min(2, 'Mindestens 2 Zeichen').max(120),
  brandColor: brandColorSchema,
  /** Aktive Fachmodule; Kernmodule sind immer aktiv und gehören nicht in die Liste. */
  modules: z
    .array(z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'Ungültiger Modulschlüssel'))
    .max(50)
    .transform((keys) => [...new Set(keys)].sort()),
  logoAssetId: uuidSchema.nullable(),
});
export type TenantConfig = z.output<typeof tenantConfigSchema>;
export type TenantConfigInput = z.input<typeof tenantConfigSchema>;

const expectedVersion = z.number({ message: 'Erwartete Version fehlt' }).int().min(0);
const note = z
  .string()
  .trim()
  .max(500, 'Höchstens 500 Zeichen')
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

export const previewConfigSchema = z.object({ config: tenantConfigSchema });
export const publishConfigSchema = z.object({ config: tenantConfigSchema, expectedVersion, note });
export type PublishConfigInput = z.input<typeof publishConfigSchema>;
export const restoreConfigSchema = z.object({ expectedVersion, note });
export type RestoreConfigInput = z.input<typeof restoreConfigSchema>;

export type ConfigVersionSource = 'create' | 'migration' | 'publish' | 'restore' | 'tenant' | 'module';

export const CONFIG_SOURCE_LABELS: Record<ConfigVersionSource, string> = {
  create: 'Mandant erstellt',
  migration: 'Ausgangsstand',
  publish: 'Veröffentlicht',
  restore: 'Zurückgesetzt',
  tenant: 'Stammdaten geändert',
  module: 'Modul geändert',
};

export type ConfigChange =
  | { field: 'name' | 'brandColor'; from: string; to: string }
  | { field: 'logo'; from: string | null; to: string | null }
  | { field: 'module'; module: string; moduleName: string; to: 'enabled' | 'disabled' };

export interface ConfigProblem {
  module: string;
  reason: string;
  message: string;
}

export interface ConfigPreview {
  currentVersion: number;
  current: TenantConfig;
  proposed: TenantConfig;
  changes: ConfigChange[];
  problems: ConfigProblem[];
  /** Veröffentlichbar: keine Probleme und mindestens eine Änderung. */
  publishable: boolean;
}

export interface ConfigVersion {
  version: number;
  source: ConfigVersionSource;
  note: string | null;
  config: TenantConfig;
  createdBy: string | null;
  createdAt: string;
}

export interface ConfigState {
  currentVersion: number;
  current: TenantConfig;
  versions: ConfigVersion[];
}

export const LOGO_MAX_BYTES = 256 * 1024;
export const LOGO_CONTENT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type LogoContentType = (typeof LOGO_CONTENT_TYPES)[number];

/** Erkennt das Bildformat an der Dateisignatur (nicht am angegebenen Typ). */
export function sniffImageType(bytes: Uint8Array): LogoContentType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
    return 'image/webp';
  return null;
}

export interface UploadedAsset {
  id: string;
  contentType: LogoContentType;
  byteSize: number;
}
