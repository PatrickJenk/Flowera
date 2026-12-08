import type { TemplateKey } from '@flowera/contracts';
import { ALL_PERMISSIONS, registry } from '@flowera/module-registry';
import type { Tx } from '../db/db.service.js';
import { snapshotTenantConfig } from './config-versions.js';

/**
 * Systemrollen jedes Mandanten. Sie sind nicht veränderbar.
 * Änderungen hier brauchen eine Datenmigration für bestehende Mandanten (siehe 0003_projects_time, 0005_assets).
 */
export const SYSTEM_ROLES = [
  { key: 'admin', name: 'Administration', description: 'Voller Zugriff auf alle aktiven Module.', permissions: [ALL_PERMISSIONS] },
  {
    key: 'member',
    name: 'Mitarbeit',
    description: 'Fachdaten erfassen und bearbeiten.',
    permissions: [
      'assets.read',
      'assets.write',
      'contacts.read',
      'contacts.write',
      'core.members.read',
      'maintenance.read',
      'maintenance.write',
      'projects.read',
      'projects.write',
      'tasks.read',
      'tasks.write',
      'time.entries.own',
    ],
  },
  {
    key: 'viewer',
    name: 'Lesezugriff',
    description: 'Fachdaten nur anzeigen.',
    permissions: ['assets.read', 'contacts.read', 'maintenance.read', 'projects.read', 'tasks.read'],
  },
] as const;

export type SystemRoleKey = (typeof SYSTEM_ROLES)[number]['key'];

export interface ProvisionInput {
  name: string;
  slug: string;
  templateKey: TemplateKey;
  brandColor: string;
  isDemo?: boolean;
  admin: { email: string; displayName: string };
  /** Person, die den Mandanten in Flowera Studio erstellt (Konfigurationsversion 1). */
  actorId?: string | null;
}

/**
 * Erstellt Mandant, Systemrollen, Module gemäss Vorlage und den ersten Administrator.
 * Muss innerhalb einer Transaktion der Kontrollebene laufen.
 */
export async function provisionTenant(tx: Tx, input: ProvisionInput) {
  const { enable, planned } = registry.resolveTemplate(input.templateKey);
  const tenant = await tx.tenant.create({
    data: {
      name: input.name,
      slug: input.slug,
      templateKey: input.templateKey,
      brandColor: input.brandColor,
      isDemo: input.isDemo ?? false,
    },
  });
  const roles = new Map<SystemRoleKey, string>();
  for (const role of SYSTEM_ROLES) {
    const created = await tx.role.create({
      data: {
        tenantId: tenant.id,
        key: role.key,
        name: role.name,
        description: role.description,
        permissions: [...role.permissions],
        isSystem: true,
      },
    });
    roles.set(role.key, created.id);
  }
  await tx.tenantModule.createMany({
    data: enable.map((key) => ({ tenantId: tenant.id, moduleKey: key, version: registry.get(key)!.version, enabled: true })),
  });
  const adminMembership = await addMember(tx, tenant.id, input.admin, roles.get('admin')!, input.isDemo ?? false);
  await snapshotTenantConfig(tx, tenant.id, 'create', { actorId: input.actorId ?? null });
  return { tenant, roles, enabledModules: enable, plannedModules: planned, adminMembership };
}

/** Verknüpft eine bestehende globale Identität oder legt sie an. */
export async function addMember(tx: Tx, tenantId: string, person: { email: string; displayName: string }, roleId: string, isDemo = false) {
  const user = await tx.user.upsert({
    where: { email: person.email },
    create: { email: person.email, displayName: person.displayName, isDemo },
    update: {},
  });
  return tx.membership.create({ data: { tenantId, userId: user.id, roleId } });
}
