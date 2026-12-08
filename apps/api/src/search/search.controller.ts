import { Controller, Get, Inject, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { searchQuerySchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { ZodPipe, ZodQuery } from '../common/zod.js';
import { SearchService } from './search.service.js';

@ApiTags('Suche')
@Controller('t/:slug/search')
export class SearchController {
  constructor(@Inject(SearchService) private readonly searchService: SearchService) {}

  /** Jedes Mitglied; die Bereiche richten sich nach den eigenen Leserechten. */
  @TenantAccess()
  @Get()
  @ZodQuery(searchQuerySchema)
  search(@Req() req: Request, @Query(new ZodPipe(searchQuerySchema)) query: z.output<typeof searchQuerySchema>) {
    return this.searchService.search(req.flowera, query.q);
  }
}
