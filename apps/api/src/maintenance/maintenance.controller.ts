import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createMaintenanceOrderSchema,
  maintenanceQuerySchema,
  maintenanceStatusChangeSchema,
  updateMaintenanceOrderSchema,
} from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { MaintenanceService } from './maintenance.service.js';

@ApiTags('Instandhaltung')
@Controller('t/:slug/maintenance-orders')
export class MaintenanceController {
  constructor(@Inject(MaintenanceService) private readonly orders: MaintenanceService) {}

  @TenantAccess('maintenance.read')
  @Get()
  @ZodQuery(maintenanceQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(maintenanceQuerySchema)) query: z.output<typeof maintenanceQuerySchema>) {
    return this.orders.list(req.flowera, query);
  }

  @TenantAccess('maintenance.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.orders.get(req.flowera, id);
  }

  @TenantAccess('maintenance.write')
  @Post()
  @ZodBody(createMaintenanceOrderSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createMaintenanceOrderSchema)) body: z.output<typeof createMaintenanceOrderSchema>) {
    return this.orders.create(req.flowera, body);
  }

  @TenantAccess('maintenance.write')
  @Patch(':id')
  @ZodBody(updateMaintenanceOrderSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateMaintenanceOrderSchema)) body: z.output<typeof updateMaintenanceOrderSchema>,
  ) {
    return this.orders.update(req.flowera, id, body);
  }

  @TenantAccess('maintenance.write')
  @Post(':id/status')
  @HttpCode(200)
  @ZodBody(maintenanceStatusChangeSchema)
  changeStatus(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(maintenanceStatusChangeSchema)) body: z.output<typeof maintenanceStatusChangeSchema>,
  ) {
    return this.orders.changeStatus(req.flowera, id, body);
  }

  @TenantAccess('maintenance.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.orders.remove(req.flowera, id);
  }
}
