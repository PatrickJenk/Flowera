import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { assetImportSchema, assetQuerySchema, createAssetSchema, updateAssetSchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { AssetImportService } from './asset-import.service.js';
import { AssetsService } from './assets.service.js';

@ApiTags('Anlagen')
@Controller('t/:slug/assets')
export class AssetsController {
  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Inject(AssetImportService) private readonly importer: AssetImportService,
  ) {}

  @TenantAccess('assets.read')
  @Get()
  @ZodQuery(assetQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(assetQuerySchema)) query: z.output<typeof assetQuerySchema>) {
    return this.assets.list(req.flowera, query);
  }

  @TenantAccess('assets.read')
  @Get('tree')
  tree(@Req() req: Request) {
    return this.assets.tree(req.flowera);
  }

  @TenantAccess('assets.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.assets.get(req.flowera, id);
  }

  @TenantAccess('assets.write')
  @Post()
  @ZodBody(createAssetSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createAssetSchema)) body: z.output<typeof createAssetSchema>) {
    return this.assets.create(req.flowera, body);
  }

  /** CSV-Import: `dryRun` prüft nur; sonst alles oder nichts (ADR 0016). */
  @TenantAccess('assets.write')
  @Post('import')
  @HttpCode(200)
  @ZodBody(assetImportSchema)
  import(@Req() req: Request, @Body(new ZodPipe(assetImportSchema)) body: z.output<typeof assetImportSchema>) {
    return this.importer.import(req.flowera, body);
  }

  @TenantAccess('assets.write')
  @Patch(':id')
  @ZodBody(updateAssetSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateAssetSchema)) body: z.output<typeof updateAssetSchema>,
  ) {
    return this.assets.update(req.flowera, id, body);
  }

  @TenantAccess('assets.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.assets.remove(req.flowera, id);
  }
}
