-- Meilenstein 4: Anlagenregister (F10).

-- CreateEnum
CREATE TYPE "AssetType" AS ENUM ('substation', 'transformer_station', 'transformer', 'switchgear', 'line', 'cable', 'pv_plant', 'storage', 'other');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('planned', 'in_operation', 'out_of_service', 'decommissioned');

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AssetType" NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'in_operation',
    "parent_id" UUID,
    "street" TEXT,
    "postal_code" TEXT,
    "city" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "commissioned_on" DATE,
    "manufacturer" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "notes" TEXT,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assets_tenant_id_parent_id_idx" ON "assets"("tenant_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "assets_tenant_id_id_key" ON "assets"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assets_tenant_id_number_key" ON "assets"("tenant_id", "number");

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_tenant_id_parent_id_fkey" FOREIGN KEY ("tenant_id", "parent_id") REFERENCES "assets"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== Fachliche Regeln =====
ALTER TABLE "assets"
  ADD CONSTRAINT "assets_number_format" CHECK ("number" ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$'),
  ADD CONSTRAINT "assets_name_not_blank" CHECK (length(btrim("name")) > 0),
  ADD CONSTRAINT "assets_not_own_parent" CHECK ("parent_id" IS NULL OR "parent_id" <> "id"),
  ADD CONSTRAINT "assets_latitude_range" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "assets_longitude_range" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180),
  ADD CONSTRAINT "assets_coordinates_pair" CHECK (("latitude" IS NULL) = ("longitude" IS NULL));

-- Hierarchie: keine Zyklen, höchstens 8 Ebenen. Gilt für alle Schreibwege (auch ausserhalb der API).
-- Die Sperre pro Mandant serialisiert gleichzeitiges Umhängen (sonst wären gekreuzte Zyklen möglich).
CREATE FUNCTION assets_check_hierarchy() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  has_cycle boolean;
  ancestor_depth int;
  subtree_height int := 0;
BEGIN
  IF NEW."parent_id" IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('assets:' || NEW."tenant_id"::text, 0));

  WITH RECURSIVE up(id, parent_id, depth, path) AS (
    SELECT a."id", a."parent_id", 1, ARRAY[a."id"]
      FROM "assets" a WHERE a."tenant_id" = NEW."tenant_id" AND a."id" = NEW."parent_id"
    UNION ALL
    SELECT a."id", a."parent_id", up.depth + 1, up.path || a."id"
      FROM "assets" a JOIN up ON a."id" = up.parent_id
      WHERE a."tenant_id" = NEW."tenant_id" AND NOT a."id" = ANY (up.path) AND up.depth < 64
  )
  SELECT coalesce(bool_or(id = NEW."id"), false), coalesce(max(depth), 0) INTO has_cycle, ancestor_depth FROM up;

  IF has_cycle THEN
    RAISE EXCEPTION 'Zyklische Anlagenhierarchie' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    WITH RECURSIVE down(id, depth) AS (
      SELECT NEW."id", 0
      UNION ALL
      SELECT a."id", down.depth + 1
        FROM "assets" a JOIN down ON a."parent_id" = down.id
        WHERE a."tenant_id" = NEW."tenant_id" AND down.depth < 64
    )
    SELECT max(depth) INTO subtree_height FROM down;
  END IF;

  IF ancestor_depth + 1 + subtree_height > 8 THEN
    RAISE EXCEPTION 'Anlagenhierarchie zu tief (höchstens 8 Ebenen)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION assets_check_hierarchy() FROM PUBLIC;

CREATE TRIGGER assets_check_hierarchy
  BEFORE INSERT OR UPDATE OF "parent_id" ON "assets"
  FOR EACH ROW EXECUTE FUNCTION assets_check_hierarchy();

-- ===== Mandantentrennung (Muster aus 0002_rls) =====
ALTER TABLE "assets" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "assets" TO flowera_app;
CREATE POLICY tenant_isolation ON "assets" TO flowera_app
  USING ("tenant_id" = app_current_tenant_id()) WITH CHECK ("tenant_id" = app_current_tenant_id());
-- Bewusst KEIN Grant für flowera_platform.

-- ===== Systemrollen (nur additiv) =====
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['assets.read', 'assets.write']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'member';
UPDATE "roles"
  SET "permissions" = ARRAY(SELECT DISTINCT unnest("permissions" || ARRAY['assets.read']) ORDER BY 1)
  WHERE "is_system" AND "key" = 'viewer';
