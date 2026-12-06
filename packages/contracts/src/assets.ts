import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';
import { isoDateSchema } from './projects.js';

export const assetTypeSchema = z.enum([
  'substation',
  'transformer_station',
  'transformer',
  'switchgear',
  'line',
  'cable',
  'pv_plant',
  'storage',
  'other',
]);
export type AssetType = z.infer<typeof assetTypeSchema>;

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  substation: 'Unterwerk',
  transformer_station: 'Trafostation',
  transformer: 'Transformator',
  switchgear: 'Schaltanlage',
  line: 'Leitung',
  cable: 'Kabel',
  pv_plant: 'PV-Anlage',
  storage: 'Speicher',
  other: 'Sonstige',
};

export const assetStatusSchema = z.enum(['planned', 'in_operation', 'out_of_service', 'decommissioned']);
export type AssetStatus = z.infer<typeof assetStatusSchema>;

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  planned: 'Geplant',
  in_operation: 'In Betrieb',
  out_of_service: 'Ausser Betrieb',
  decommissioned: 'Stillgelegt',
};

/** Maximale Tiefe der Anlagenhierarchie (Wurzel = Ebene 1). */
export const ASSET_MAX_DEPTH = 8;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen`)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

/** Koordinate als Zahl oder Text («46,9480» oder «46.9480»); leer = null. */
const coordinate = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string().trim()])
    .transform((value, ctx) => {
      if (value === '') return null;
      const number = typeof value === 'number' ? value : Number(value.replace(',', '.'));
      if (!Number.isFinite(number) || number < min || number > max) {
        ctx.addIssue({ code: 'custom', message: `${label} zwischen ${min} und ${max}` });
        return z.NEVER;
      }
      return Math.round(number * 1e6) / 1e6;
    })
    .nullable()
    .optional();

const assetFields = {
  number: z
    .string()
    .trim()
    .min(1, 'Anlagennummer ist erforderlich')
    .max(40, 'Höchstens 40 Zeichen')
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Nur Buchstaben, Ziffern, Punkt, Bindestrich und Schrägstrich'),
  name: z.string().trim().min(1, 'Name ist erforderlich').max(160),
  type: assetTypeSchema,
  status: assetStatusSchema.default('in_operation'),
  parentId: uuidSchema.nullable().optional(),
  street: optionalText(160),
  postalCode: optionalText(12),
  city: optionalText(80),
  latitude: coordinate(-90, 90, 'Breite'),
  longitude: coordinate(-180, 180, 'Länge'),
  commissionedOn: isoDateSchema
    .or(z.literal(''))
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  manufacturer: optionalText(120),
  model: optionalText(120),
  serialNumber: optionalText(80),
  notes: optionalText(4000),
};

const bothOrNone = (value: { latitude?: number | null; longitude?: number | null }) =>
  (value.latitude == null) === (value.longitude == null) || (value.latitude === undefined && value.longitude === undefined);
const bothOrNoneIssue = { message: 'Breite und Länge gemeinsam angeben', path: ['longitude'] };

export const createAssetSchema = z.object(assetFields).refine(bothOrNone, bothOrNoneIssue);
export type CreateAssetInput = z.input<typeof createAssetSchema>;

export const updateAssetSchema = z
  .object(assetFields)
  .partial()
  .extend({ status: assetStatusSchema.optional() })
  .refine(bothOrNone, bothOrNoneIssue);
export type UpdateAssetInput = z.input<typeof updateAssetSchema>;

export const assetQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  type: assetTypeSchema.optional(),
  status: assetStatusSchema.optional(),
  /** `root`: nur oberste Ebene; sonst ID der übergeordneten Anlage. */
  parent: z.union([z.literal('root'), uuidSchema]).optional(),
  sort: z.enum(['number', '-number', 'name', '-name', 'createdAt', '-createdAt']).default('number'),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type AssetQuery = z.infer<typeof assetQuerySchema>;

export interface AssetRef {
  id: string;
  number: string;
  name: string;
  type: AssetType;
}

export interface Asset extends AssetRef {
  status: AssetStatus;
  parent: AssetRef | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  commissionedOn: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  notes: string | null;
  childCount: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AssetDetail extends Asset {
  /** Pfad von der Wurzel bis zur übergeordneten Anlage. */
  ancestors: AssetRef[];
  children: Array<AssetRef & { status: AssetStatus }>;
}

/** Knoten für die Baumansicht (flache Liste in Baumreihenfolge). */
export interface AssetTreeNode extends AssetRef {
  status: AssetStatus;
  parentId: string | null;
  depth: number;
}
