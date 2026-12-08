import { z } from 'zod';
import { brandColorSchema, displayNameSchema, emailSchema, slugSchema, uuidSchema } from './common.js';

export const TEMPLATE_KEYS = ['energy', 'engineering', 'craft'] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export const tenantStatusSchema = z.enum(['active', 'suspended']);
export type TenantStatus = z.infer<typeof tenantStatusSchema>;

export const createTenantSchema = z.object({
  name: z.string().trim().min(2, 'Mindestens 2 Zeichen').max(120),
  slug: slugSchema,
  templateKey: z.enum(TEMPLATE_KEYS, { message: 'Bitte eine Branchenvorlage wählen' }),
  brandColor: brandColorSchema.default('#0F766E'),
  admin: z.object({ email: emailSchema, displayName: displayNameSchema }),
});
export type CreateTenantInput = z.input<typeof createTenantSchema>;

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    brandColor: brandColorSchema,
    status: tenantStatusSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Keine Änderung angegeben' });
export type UpdateTenantInput = z.input<typeof updateTenantSchema>;

export const addMemberSchema = z.object({
  email: emailSchema,
  displayName: displayNameSchema,
  roleId: uuidSchema,
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberSchema = z
  .object({ roleId: uuidSchema, status: z.enum(['active', 'disabled']) })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Keine Änderung angegeben' });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export const roleInputSchema = z.object({
  name: z.string().trim().min(2, 'Mindestens 2 Zeichen').max(60),
  description: z.string().trim().max(240).default(''),
  permissions: z.array(z.string().min(1).max(80)).max(200),
});
export type RoleInput = z.input<typeof roleInputSchema>;

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  templateKey: string;
  status: TenantStatus;
  brandColor: string;
  memberCount: number;
  enabledModules: string[];
  createdAt: string;
}

export interface TenantBranding {
  id: string;
  slug: string;
  name: string;
  brandColor: string;
  /** Pfad zum Logo (gleicher Origin, nur für Mitglieder) oder null. */
  logoUrl: string | null;
}

export interface Role {
  id: string;
  key: string | null;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  memberCount: number;
}

export interface Member {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  roleId: string;
  roleName: string;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  action: string;
  objectType: string;
  objectId: string | null;
  result: 'success' | 'denied' | 'failure';
  actor: string | null;
  createdAt: string;
}

export interface TenantContextInfo {
  tenant: TenantBranding;
  user: { id: string; displayName: string; email: string };
  role: { id: string; name: string };
  /** Nur wirksame Berechtigungen (Rolle und aktives Modul). */
  permissions: string[];
  /** Aktive Module des Mandanten (inkl. Kern). */
  enabledModules: string[];
  navigation: Array<{ moduleKey: string; label: string; path: string; icon: string }>;
}

export interface DashboardData {
  tenantName: string;
  memberCount: number | null;
  contactCount: number | null;
  /** Geplante und aktive Projekte. */
  openProjectCount: number | null;
  /** Eigene Zeit in den letzten 7 Tagen (inkl. heute). */
  myRecentMinutes: number | null;
  /** Eingereichte Zeiteinträge anderer Mitglieder, die auf Freigabe warten. */
  pendingApprovalCount: number | null;
  /** Offene, geplante und laufende Instandhaltungsaufträge. */
  openMaintenanceCount: number | null;
  /** Davon mit Fälligkeit vor heute (Europe/Zurich). */
  overdueMaintenanceCount: number | null;
  /** Mir zugewiesene, nicht erledigte Aufgaben. */
  myOpenTaskCount: number | null;
  /** Davon überfällig (Europe/Zurich). */
  myOverdueTaskCount: number | null;
  enabledModules: Array<{ key: string; name: string }>;
  recentActivity: AuditEvent[] | null;
}
