import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  type ConfigChange,
  type ConfigPreview,
  type ConfigProblem,
  type ConfigState,
  type ConfigVersionSource,
  LOGO_MAX_BYTES,
  type TenantConfig,
  type UploadedAsset,
  type publishConfigSchema,
  type restoreConfigSchema,
  sniffImageType,
  tenantConfigSchema,
} from '@flowera/contracts';
import { registry } from '@flowera/module-registry';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { AppError, notFound } from '../common/errors.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { PlatformDb, type Tx } from '../db/db.service.js';
import { latestConfigVersion, readTenantConfig, snapshotTenantConfig } from '../tenancy/config-versions.js';
import { ACTIVATION_MESSAGES } from './studio.service.js';

type PublishInput = z.output<typeof publishConfigSchema>;
type RestoreInput = z.output<typeof restoreConfigSchema>;

/**
 * Versionierte Mandantenkonfiguration (Flowera Studio, Kontrollebene).
 * Vorschau ist zustandslos; Veröffentlichen prüft die erwartete Version (optimistische Sperre),
 * wendet die Änderung an und hält sie als neue Version fest. Fachdaten werden nie gelöscht.
 */
@Injectable()
export class ConfigService {
  constructor(
    @Inject(PlatformDb) private readonly db: PlatformDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async state(tenantId: string): Promise<ConfigState> {
    const client = this.db.client;
    if (!(await client.tenant.findUnique({ where: { id: tenantId }, select: { id: true } }))) throw notFound('Mandant nicht gefunden');
    return client.$transaction(async (tx) => {
      const rows = await tx.tenantConfigVersion.findMany({ where: { tenantId }, orderBy: { version: 'desc' }, take: 50 });
      const names = await actorNames(
        tx,
        rows.map((r) => r.createdById),
      );
      return {
        currentVersion: rows[0]?.version ?? 0,
        current: await readTenantConfig(tx, tenantId),
        versions: rows.map((r) => ({
          version: r.version,
          source: r.source as ConfigVersionSource,
          note: r.note,
          config: r.config as TenantConfig,
          createdBy: r.createdById ? (names.get(r.createdById) ?? null) : null,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    });
  }

  async preview(tenantId: string, proposed: TenantConfig): Promise<ConfigPreview> {
    return this.db.client.$transaction(async (tx) => {
      await assertTenant(tx, tenantId);
      return this.compute(tx, tenantId, proposed);
    });
  }

  /** Vorschau für das Zurücksetzen auf eine frühere Version. */
  async previewRestore(tenantId: string, version: number): Promise<ConfigPreview> {
    return this.db.client.$transaction(async (tx) => {
      await assertTenant(tx, tenantId);
      return this.compute(tx, tenantId, await loadVersion(tx, tenantId, version));
    });
  }

  async publish(ctx: FloweraRequestContext, tenantId: string, input: PublishInput): Promise<{ version: number }> {
    return this.apply(ctx, tenantId, input.config, input.expectedVersion, 'publish', input.note ?? null);
  }

  async restore(ctx: FloweraRequestContext, tenantId: string, version: number, input: RestoreInput): Promise<{ version: number }> {
    const config = await this.db.client.$transaction((tx) => loadVersion(tx, tenantId, version));
    return this.apply(
      ctx,
      tenantId,
      config,
      input.expectedVersion,
      'restore',
      input.note ?? `Zurückgesetzt auf Version ${version}`,
      version,
    );
  }

  /** Logo prüfen und speichern. Es wird erst mit dem Veröffentlichen einer Konfiguration wirksam. */
  async uploadLogo(ctx: FloweraRequestContext, tenantId: string, body: unknown): Promise<UploadedAsset> {
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'LOGO_INVALID', 'Bitte eine Bilddatei (PNG, JPEG oder WebP) senden');
    }
    if (body.length > LOGO_MAX_BYTES) {
      throw new AppError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'LOGO_TOO_LARGE',
        `Das Logo darf höchstens ${LOGO_MAX_BYTES / 1024} KB gross sein`,
      );
    }
    const contentType = sniffImageType(body);
    if (!contentType) {
      throw new AppError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'LOGO_INVALID',
        'Nur PNG, JPEG oder WebP sind erlaubt (SVG ist aus Sicherheitsgründen ausgeschlossen)',
      );
    }
    return this.db.client.$transaction(async (tx) => {
      await assertTenant(tx, tenantId);
      const asset = await tx.tenantAsset.create({
        data: {
          tenantId,
          kind: 'logo',
          contentType,
          data: new Uint8Array(body),
          byteSize: body.length,
          sha256: createHash('sha256').update(body).digest('hex'),
          createdById: ctx.user?.id ?? null,
        },
        select: { id: true, byteSize: true },
      });
      await this.audit.platformEvent(
        ctx,
        { action: 'asset.upload', objectType: 'asset', objectId: asset.id, tenantId, metadata: { contentType, byteSize: asset.byteSize } },
        tx,
      );
      return { id: asset.id, contentType, byteSize: asset.byteSize };
    });
  }

  async asset(tenantId: string, assetId: string): Promise<{ contentType: string; data: Uint8Array }> {
    const asset = await this.db.client.tenantAsset.findFirst({
      where: { id: assetId, tenantId },
      select: { contentType: true, data: true },
    });
    if (!asset) throw notFound('Datei nicht gefunden');
    return asset;
  }

  private async apply(
    ctx: FloweraRequestContext,
    tenantId: string,
    proposed: TenantConfig,
    expectedVersion: number,
    source: 'publish' | 'restore',
    note: string | null,
    restoredFrom?: number,
  ): Promise<{ version: number }> {
    return this.db.client.$transaction(async (tx) => {
      // Sperre serialisiert alle Konfigurationsänderungen eines Mandanten.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`;
      if (locked.length === 0) throw notFound('Mandant nicht gefunden');
      const latest = await latestConfigVersion(tx, tenantId);
      if (latest !== expectedVersion) {
        throw new AppError(
          HttpStatus.CONFLICT,
          'CONFIG_VERSION_CONFLICT',
          `Die Konfiguration wurde inzwischen geändert (aktuell Version ${latest}). Bitte die Vorschau neu laden.`,
        );
      }
      const preview = await this.compute(tx, tenantId, proposed);
      if (preview.problems.length) {
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONFIG_INVALID', preview.problems.map((p) => p.message).join('; '));
      }
      if (preview.changes.length === 0)
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONFIG_UNCHANGED', 'Keine Änderungen gegenüber der aktuellen Version');

      const { current } = preview;
      await tx.tenant.update({
        where: { id: tenantId },
        data: { name: proposed.name, brandColor: proposed.brandColor, logoAssetId: proposed.logoAssetId },
      });
      for (const key of proposed.modules.filter((k) => !current.modules.includes(k))) {
        const version = registry.get(key)!.version;
        await tx.tenantModule.upsert({
          where: { tenantId_moduleKey: { tenantId, moduleKey: key } },
          create: { tenantId, moduleKey: key, version, enabled: true },
          update: { enabled: true, version },
        });
      }
      // Deaktivieren setzt nur den Status; Fachdaten bleiben erhalten.
      const removed = current.modules.filter((k) => !proposed.modules.includes(k));
      if (removed.length) await tx.tenantModule.updateMany({ where: { tenantId, moduleKey: { in: removed } }, data: { enabled: false } });

      const version = await snapshotTenantConfig(tx, tenantId, source, { note, actorId: ctx.user?.id ?? null });
      await this.audit.platformEvent(
        ctx,
        {
          action: source === 'restore' ? 'config.restore' : 'config.publish',
          objectType: 'tenant_config',
          objectId: String(version),
          tenantId,
          metadata: { version, changes: preview.changes.length, ...(restoredFrom ? { restoredFrom } : {}) },
        },
        tx,
      );
      return { version };
    });
  }

  private async compute(tx: Tx, tenantId: string, proposed: TenantConfig): Promise<ConfigPreview> {
    const current = await readTenantConfig(tx, tenantId);
    const changes: ConfigChange[] = [];
    if (current.name !== proposed.name) changes.push({ field: 'name', from: current.name, to: proposed.name });
    if (current.brandColor !== proposed.brandColor)
      changes.push({ field: 'brandColor', from: current.brandColor, to: proposed.brandColor });
    if (current.logoAssetId !== proposed.logoAssetId) changes.push({ field: 'logo', from: current.logoAssetId, to: proposed.logoAssetId });
    const moduleName = (key: string) => registry.get(key)?.name ?? key;
    for (const key of proposed.modules.filter((k) => !current.modules.includes(k))) {
      changes.push({ field: 'module', module: key, moduleName: moduleName(key), to: 'enabled' });
    }
    for (const key of current.modules.filter((k) => !proposed.modules.includes(k))) {
      changes.push({ field: 'module', module: key, moduleName: moduleName(key), to: 'disabled' });
    }

    const problems: ConfigProblem[] = [];
    const check = registry.checkModuleSet(proposed.modules);
    if (!check.ok) {
      for (const p of check.problems) {
        const message = ACTIVATION_MESSAGES[p.reason as keyof typeof ACTIVATION_MESSAGES] ?? 'Ungültig';
        problems.push({
          module: p.module,
          reason: p.reason,
          message: `${moduleName(p.module)}: ${message} (${p.modules.map(moduleName).join(', ')})`,
        });
      }
    }
    if (proposed.logoAssetId && proposed.logoAssetId !== current.logoAssetId) {
      const asset = await tx.tenantAsset.findFirst({ where: { id: proposed.logoAssetId, tenantId }, select: { id: true } });
      if (!asset) problems.push({ module: 'logo', reason: 'unknown-asset', message: 'Logo nicht gefunden' });
    }
    return {
      currentVersion: await latestConfigVersion(tx, tenantId),
      current,
      proposed,
      changes,
      problems,
      publishable: problems.length === 0 && changes.length > 0,
    };
  }
}

async function assertTenant(tx: Tx, tenantId: string): Promise<void> {
  if (!(await tx.tenant.findUnique({ where: { id: tenantId }, select: { id: true } }))) throw notFound('Mandant nicht gefunden');
}

async function loadVersion(tx: Tx, tenantId: string, version: number): Promise<TenantConfig> {
  const row = await tx.tenantConfigVersion.findUnique({ where: { tenantId_version: { tenantId, version } } });
  if (!row) throw notFound('Version nicht gefunden');
  const parsed = tenantConfigSchema.safeParse(row.config);
  if (!parsed.success) throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'CONFIG_INVALID', 'Diese Version ist nicht mehr gültig');
  return parsed.data;
}

async function actorNames(tx: Tx, ids: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const users = await tx.user.findMany({ where: { id: { in: unique } }, select: { id: true, displayName: true } });
  return new Map(users.map((u) => [u.id, u.displayName]));
}
