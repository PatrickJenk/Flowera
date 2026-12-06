-- Meilenstein 3: Versionierte Mandantenkonfiguration und Logos.

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "logo_asset_id" UUID;

-- CreateTable
CREATE TABLE "tenant_config_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "config" JSONB NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_config_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenant_config_versions_tenant_id_version_key" ON "tenant_config_versions"("tenant_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_assets_tenant_id_id_key" ON "tenant_assets"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "tenant_config_versions" ADD CONSTRAINT "tenant_config_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_assets" ADD CONSTRAINT "tenant_assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Logo muss zum gleichen Mandanten gehören (nicht im Prisma-Schema abgebildet).
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_logo_asset_fkey"
  FOREIGN KEY ("id", "logo_asset_id") REFERENCES "tenant_assets"("tenant_id", "id") ON DELETE RESTRICT;

ALTER TABLE "tenant_config_versions"
  ADD CONSTRAINT "tenant_config_versions_version_positive" CHECK ("version" >= 1),
  ADD CONSTRAINT "tenant_config_versions_source" CHECK ("source" IN ('create', 'migration', 'publish', 'restore', 'tenant', 'module')),
  ADD CONSTRAINT "tenant_config_versions_config_object" CHECK (jsonb_typeof("config") = 'object'),
  ADD CONSTRAINT "tenant_config_versions_note_length" CHECK ("note" IS NULL OR length("note") <= 500);

ALTER TABLE "tenant_assets"
  ADD CONSTRAINT "tenant_assets_kind" CHECK ("kind" = 'logo'),
  ADD CONSTRAINT "tenant_assets_content_type" CHECK ("content_type" IN ('image/png', 'image/jpeg', 'image/webp')),
  ADD CONSTRAINT "tenant_assets_size" CHECK ("byte_size" BETWEEN 1 AND 262144 AND "byte_size" = octet_length("data")),
  ADD CONSTRAINT "tenant_assets_sha256" CHECK ("sha256" ~ '^[0-9a-f]{64}$');

-- ===== Rechte =====
ALTER TABLE "tenant_config_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_assets" ENABLE ROW LEVEL SECURITY;

-- Kontrollebene: nur lesen und anfügen (Versionen und Dateien sind unveränderlich).
GRANT SELECT, INSERT ON "tenant_config_versions", "tenant_assets" TO flowera_platform;
CREATE POLICY platform_all ON "tenant_config_versions" TO flowera_platform USING (true) WITH CHECK (true);
CREATE POLICY platform_all ON "tenant_assets" TO flowera_platform USING (true) WITH CHECK (true);

-- Datenebene: Mitglieder lesen die Dateien ihres Mandanten (Logo im Kundenportal).
GRANT SELECT ON "tenant_assets" TO flowera_app;
CREATE POLICY tenant_isolation ON "tenant_assets" FOR SELECT TO flowera_app
  USING ("tenant_id" = app_current_tenant_id());

-- ===== Ausgangsversion für bestehende Mandanten =====
INSERT INTO "tenant_config_versions" ("tenant_id", "version", "source", "note", "config")
SELECT t."id", 1, 'migration', 'Ausgangsstand vor Einführung der Versionierung',
  jsonb_build_object(
    'name', t."name",
    'brandColor', t."brand_color",
    'modules', COALESCE((
      SELECT jsonb_agg(m."module_key" ORDER BY m."module_key")
      FROM "tenant_modules" m
      WHERE m."tenant_id" = t."id" AND m."enabled" AND m."module_key" <> 'core'
    ), '[]'::jsonb),
    'logoAssetId', NULL
  )
FROM "tenants" t;
