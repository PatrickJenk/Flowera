import { Inject, Injectable } from '@nestjs/common';
import {
  ASSET_IMPORT_COLUMNS,
  ASSET_IMPORT_MAX_ROWS,
  ASSET_MAX_DEPTH,
  type AssetImportColumn,
  type AssetImportResult,
  type AssetImportRow,
  type assetImportSchema,
  createAssetSchema,
  parseAssetStatus,
  parseAssetType,
  parseCsv,
  parseSwissDate,
} from '@flowera/contracts';
import type { z } from 'zod';
import { AuditService } from '../common/audit.service.js';
import { toDbDate } from '../common/dates.js';
import type { FloweraRequestContext } from '../common/request-context.js';
import { TenantDb, type Tx } from '../db/db.service.js';
import { tenantOf } from '../tenant/tenant.service.js';

type ImportInput = z.output<typeof assetImportSchema>;
type ValidAsset = z.output<typeof createAssetSchema>;

/** Feldnamen für Fehlermeldungen in Spaltenschreibweise. */
const HEADER_OF = Object.fromEntries(ASSET_IMPORT_COLUMNS.map((c) => [c.key, c.header])) as Record<string, string>;

interface Candidate {
  row: AssetImportRow;
  data?: ValidAsset;
}

/**
 * CSV-Import von Anlagen (ADR 0016): nur Neuanlage, alles oder nichts.
 * Die übergeordnete Anlage wird über ihre Nummer angegeben (bestehend oder in derselben Datei).
 * Zuerst wird jede Zeile geprüft; gespeichert wird nur, wenn keine Zeile einen Fehler hat.
 */
@Injectable()
export class AssetImportService {
  constructor(
    @Inject(TenantDb) private readonly db: TenantDb,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async import(ctx: FloweraRequestContext, input: ImportInput): Promise<AssetImportResult> {
    const t = tenantOf(ctx);
    const parsed = parseCsv(input.csv);
    const fileErrors: string[] = [];
    const [header, ...body] = parsed;
    if (!header) return { fileErrors: ['Die Datei enthält keine Kopfzeile'], rows: [], valid: false, created: 0 };

    // Kopfzeile: Spalten zuordnen, Pflichtspalten verlangen, unbekannte melden (Tippfehler).
    const columnIndex = new Map<AssetImportColumn, number>();
    header.cells.forEach((cell, index) => {
      const name = cell.trim().toLowerCase();
      if (name === '') return;
      const column = ASSET_IMPORT_COLUMNS.find((c) => c.header.toLowerCase() === name || c.key.toLowerCase() === name);
      if (!column) fileErrors.push(`Unbekannte Spalte «${cell.trim()}»`);
      else if (columnIndex.has(column.key)) fileErrors.push(`Spalte «${column.header}» kommt doppelt vor`);
      else columnIndex.set(column.key, index);
    });
    for (const column of ASSET_IMPORT_COLUMNS) {
      if (column.required && !columnIndex.has(column.key)) fileErrors.push(`Pflichtspalte «${column.header}» fehlt`);
    }
    if (body.length === 0) fileErrors.push('Die Datei enthält keine Anlagen');
    if (body.length > ASSET_IMPORT_MAX_ROWS) fileErrors.push(`Höchstens ${ASSET_IMPORT_MAX_ROWS} Anlagen pro Import`);
    if (fileErrors.length > 0) return { fileErrors, rows: [], valid: false, created: 0 };

    const value = (cells: string[], key: AssetImportColumn) => {
      const index = columnIndex.get(key);
      return index === undefined ? '' : (cells[index] ?? '').trim();
    };
    const candidates: Candidate[] = body.map(({ line, cells }) => {
      const row: AssetImportRow = {
        line,
        number: value(cells, 'number'),
        name: value(cells, 'name'),
        parent: value(cells, 'parent') || null,
        errors: [],
      };
      if (cells.length > header.cells.length) row.errors.push('Mehr Werte als Spalten (Trennzeichen im Text? Dann in Anführungszeichen setzen)');
      const type = parseAssetType(value(cells, 'type'));
      if (!type) row.errors.push(value(cells, 'type') ? `Typ «${value(cells, 'type')}» ist unbekannt` : 'Typ ist erforderlich');
      const status = parseAssetStatus(value(cells, 'status'));
      if (!status) row.errors.push(`Status «${value(cells, 'status')}» ist unbekannt`);
      const commissionedOn = parseSwissDate(value(cells, 'commissionedOn'));
      if (commissionedOn === undefined) row.errors.push('Inbetriebnahme: Datum als TT.MM.JJJJ angeben');
      const result = createAssetSchema.safeParse({
        number: row.number,
        name: row.name,
        type: type ?? 'other',
        status: status ?? 'in_operation',
        street: value(cells, 'street'),
        postalCode: value(cells, 'postalCode'),
        city: value(cells, 'city'),
        latitude: value(cells, 'latitude'),
        longitude: value(cells, 'longitude'),
        commissionedOn: commissionedOn ?? '',
        manufacturer: value(cells, 'manufacturer'),
        model: value(cells, 'model'),
        serialNumber: value(cells, 'serialNumber'),
        notes: value(cells, 'notes'),
      });
      if (!result.success) {
        // Pro Feld nur die erste Meldung (z. B. leere Nummer nicht zusätzlich als Formatfehler).
        const seen = new Set<string>();
        for (const issue of result.error.issues) {
          const key = String(issue.path[0] ?? '');
          if (seen.has(key)) continue;
          seen.add(key);
          const field = HEADER_OF[key];
          row.errors.push(field ? `${field}: ${issue.message}` : issue.message);
        }
      }
      return { row, data: result.success && row.errors.length === 0 ? result.data : undefined };
    });

    return this.db.run(t.id, async (tx) => {
      await this.checkReferences(tx, candidates);
      const rows = candidates.map((c) => c.row);
      const valid = rows.every((r) => r.errors.length === 0);
      if (!valid || input.dryRun) return { fileErrors: [], rows, valid, created: 0 };

      // Übergeordnete zuerst anlegen; Datenbank prüft Zyklen und Tiefe zusätzlich (Trigger).
      const ids = new Map<string, string>();
      const pending = [...candidates];
      while (pending.length > 0) {
        const index = pending.findIndex((c) => !c.row.parent || !pending.some((p) => p.row.number === c.row.parent));
        const [next] = pending.splice(index, 1);
        const data = next!.data!;
        const parentId = next!.row.parent ? (ids.get(next!.row.parent) ?? (await existingId(tx, next!.row.parent))) : null;
        const created = await tx.asset.create({
          data: {
            tenantId: t.id,
            number: data.number,
            name: data.name,
            type: data.type,
            status: data.status,
            parentId,
            street: data.street ?? null,
            postalCode: data.postalCode ?? null,
            city: data.city ?? null,
            latitude: data.latitude ?? null,
            longitude: data.longitude ?? null,
            commissionedOn: data.commissionedOn ? toDbDate(data.commissionedOn) : null,
            manufacturer: data.manufacturer ?? null,
            model: data.model ?? null,
            serialNumber: data.serialNumber ?? null,
            notes: data.notes ?? null,
          },
          select: { id: true },
        });
        ids.set(data.number, created.id);
      }
      await this.audit.tenant(tx, ctx, { action: 'asset.import', objectType: 'asset', metadata: { created: ids.size } });
      return { fileErrors: [], rows, valid: true, created: ids.size };
    });
  }

  /** Nummern (doppelt, vergeben), übergeordnete Anlagen, Zyklen und Tiefe prüfen. */
  private async checkReferences(tx: Tx, candidates: Candidate[]): Promise<void> {
    const inFile = new Map<string, Candidate>();
    for (const c of candidates) {
      if (!c.row.number) continue;
      if (inFile.has(c.row.number)) c.row.errors.push(`Nummer ${c.row.number} kommt in der Datei mehrfach vor`);
      else inFile.set(c.row.number, c);
    }
    const referenced = [...new Set([...inFile.keys(), ...candidates.flatMap((c) => (c.row.parent ? [c.row.parent] : []))])];
    // RLS: nur Anlagen des eigenen Mandanten sind sichtbar.
    const existing = new Map(
      (await tx.asset.findMany({ where: { number: { in: referenced } }, select: { id: true, number: true } })).map((a) => [a.number, a.id]),
    );
    const existingDepth = new Map<string, number>();
    for (const c of candidates) {
      if (c.row.number && existing.has(c.row.number)) c.row.errors.push(`Nummer ${c.row.number} ist bereits vergeben`);
      const parent = c.row.parent;
      if (!parent) continue;
      if (parent === c.row.number) c.row.errors.push('Anlage kann nicht sich selbst übergeordnet sein');
      else if (!inFile.has(parent) && !existing.has(parent)) c.row.errors.push(`Übergeordnete Anlage ${parent} nicht gefunden`);
      else if (!inFile.has(parent) && !existingDepth.has(parent)) existingDepth.set(parent, await depthOf(tx, existing.get(parent)!));
    }
    // Tiefe und Zyklen über die Kette in der Datei bis zu einer bestehenden Anlage.
    for (const c of candidates) {
      if (!c.row.parent || c.row.errors.some((e) => e.includes('übergeordnet') || e.includes('nicht gefunden'))) continue;
      const seen = new Set([c.row.number]);
      let depth = 1;
      let current: string | null = c.row.parent;
      while (current && inFile.has(current)) {
        if (seen.has(current)) {
          c.row.errors.push('Zyklische Zuordnung der übergeordneten Anlagen');
          break;
        }
        seen.add(current);
        depth++;
        current = inFile.get(current)!.row.parent;
      }
      if (current && !inFile.has(current)) depth += existingDepth.get(current) ?? 0;
      if (depth > ASSET_MAX_DEPTH && !c.row.errors.some((e) => e.startsWith('Zyklische'))) {
        c.row.errors.push(`Die Hierarchie darf höchstens ${ASSET_MAX_DEPTH} Ebenen haben`);
      }
    }
  }
}

async function existingId(tx: Tx, number: string): Promise<string> {
  return (await tx.asset.findFirstOrThrow({ where: { number }, select: { id: true } })).id;
}

/** Ebene einer bestehenden Anlage (Wurzel = 1). */
async function depthOf(tx: Tx, id: string): Promise<number> {
  const [row] = await tx.$queryRaw<Array<{ depth: number }>>`
    WITH RECURSIVE up AS (
      SELECT id, parent_id, 1 AS depth FROM assets WHERE id = ${id}::uuid
      UNION ALL
      SELECT a.id, a.parent_id, up.depth + 1 FROM assets a JOIN up ON a.id = up.parent_id WHERE up.depth < 64
    )
    SELECT max(depth)::int AS depth FROM up`;
  return row?.depth ?? 1;
}
