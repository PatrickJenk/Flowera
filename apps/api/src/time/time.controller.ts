import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createTimeEntrySchema,
  rejectTimeEntrySchema,
  timeEntryQuerySchema,
  timeExportQuerySchema,
  updateTimeEntrySchema,
} from '@flowera/contracts';
import type { Request, Response } from 'express';
import { sendCsv } from '../common/csv.js';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { TimeService } from './time.service.js';

/**
 * Eigene Zeit erfassen verlangt `time.entries.own`. `scope=all` verlangt zusätzlich
 * `time.entries.read` oder `time.entries.approve` (Prüfung im Service).
 */
@ApiTags('Zeiterfassung')
@Controller('t/:slug/time-entries')
export class TimeController {
  constructor(@Inject(TimeService) private readonly time: TimeService) {}

  @TenantAccess('time.entries.own')
  @Get()
  @ZodQuery(timeEntryQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(timeEntryQuerySchema)) query: z.output<typeof timeEntryQuerySchema>) {
    return this.time.list(req.flowera, query);
  }

  /** Vor `:id` deklariert, damit «export» nicht als ID gilt. */
  @TenantAccess('time.entries.own')
  @Get('export')
  @ZodQuery(timeExportQuerySchema)
  async exportCsv(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query(new ZodPipe(timeExportQuerySchema)) query: z.output<typeof timeExportQuerySchema>,
  ) {
    const { filename, csv } = await this.time.exportCsv(req.flowera, query);
    return sendCsv(res, filename, csv);
  }

  @TenantAccess('time.entries.own')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.time.get(req.flowera, id);
  }

  @TenantAccess('time.entries.own')
  @Post()
  @ZodBody(createTimeEntrySchema)
  create(@Req() req: Request, @Body(new ZodPipe(createTimeEntrySchema)) body: z.output<typeof createTimeEntrySchema>) {
    return this.time.create(req.flowera, body);
  }

  @TenantAccess('time.entries.own')
  @Patch(':id')
  @ZodBody(updateTimeEntrySchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateTimeEntrySchema)) body: z.output<typeof updateTimeEntrySchema>,
  ) {
    return this.time.update(req.flowera, id, body);
  }

  @TenantAccess('time.entries.own')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.time.remove(req.flowera, id);
  }

  @TenantAccess('time.entries.own')
  @Post(':id/submit')
  @HttpCode(200)
  submit(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.time.submit(req.flowera, id);
  }

  @TenantAccess('time.entries.approve')
  @Post(':id/approve')
  @HttpCode(200)
  approve(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.time.approve(req.flowera, id);
  }

  @TenantAccess('time.entries.approve')
  @Post(':id/reject')
  @HttpCode(200)
  @ZodBody(rejectTimeEntrySchema)
  reject(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(rejectTimeEntrySchema)) body: z.output<typeof rejectTimeEntrySchema>,
  ) {
    return this.time.reject(req.flowera, id, body);
  }
}
