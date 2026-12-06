import type { ConfigVersionSource, TenantConfig } from '@flowera/contracts';
import { registry } from '@flowera/module-registry';
import type { Tx } from '../db/db.service.js';

/** Liest die aktuell wirksame Konfiguration eines Mandanten. */
export async function readTenantConfig(tx: Tx, tenantId: string): Promise<TenantConfig> {
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const modules = await tx.tenantModule.findMany({ where: { tenantId, enabled: true }, select: { moduleKey: true } });
  return {
    name: tenant.name,
    brandColor: tenant.brandColor,
    modules: modules
      .map((m) => m.moduleKey)
      .filter((key) => !registry.get(key)?.alwaysEnabled)
      .sort(),
    logoAssetId: tenant.logoAssetId,
  };
}

export async function latestConfigVersion(tx: Tx, tenantId: string): Promise<number> {
  const latest = await tx.tenantConfigVersion.findFirst({ where: { tenantId }, orderBy: { version: 'desc' }, select: { version: true } });
  return latest?.version ?? 0;
}

/**
 * Hält den aktuellen Stand als neue, unveränderliche Version fest.
 * Muss in derselben Transaktion wie die Änderung laufen (nach Sperre des Mandanten).
 */
export async function snapshotTenantConfig(
  tx: Tx,
  tenantId: string,
  source: ConfigVersionSource,
  options: { note?: string | null; actorId?: string | null } = {},
): Promise<number> {
  const version = (await latestConfigVersion(tx, tenantId)) + 1;
  const config = await readTenantConfig(tx, tenantId);
  await tx.tenantConfigVersion.create({
    data: { tenantId, version, source, note: options.note ?? null, config, createdById: options.actorId ?? null },
  });
  return version;
}
