import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createMaintenancePlanSchema, maintenancePlanQuerySchema, updateMaintenancePlanSchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { tenantOf } from '../tenant/tenant.service.js';
import { MaintenancePlansService } from './maintenance-plans.service.js';

@ApiTags('Instandhaltung')
@Controller('t/:slug/maintenance-plans')
export class MaintenancePlansController {
  constructor(@Inject(MaintenancePlansService) private readonly plans: MaintenancePlansService) {}

  @TenantAccess('maintenance.read')
  @Get()
  @ZodQuery(maintenancePlanQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(maintenancePlanQuerySchema)) query: z.output<typeof maintenancePlanQuerySchema>) {
    return this.plans.list(req.flowera, query);
  }

  /** Alle fälligen Pläne des Mandanten sofort prüfen (sonst stündlich im Hintergrund). */
  @TenantAccess('maintenance.write')
  @Post('generate')
  @HttpCode(200)
  generateDue(@Req() req: Request) {
    return this.plans.generateDue(tenantOf(req.flowera).id, { requestId: req.flowera.requestId, userId: req.flowera.user?.id });
  }

  @TenantAccess('maintenance.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.plans.get(req.flowera, id);
  }

  @TenantAccess('maintenance.write')
  @Post()
  @ZodBody(createMaintenancePlanSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createMaintenancePlanSchema)) body: z.output<typeof createMaintenancePlanSchema>) {
    return this.plans.create(req.flowera, body);
  }

  @TenantAccess('maintenance.write')
  @Patch(':id')
  @ZodBody(updateMaintenancePlanSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateMaintenancePlanSchema)) body: z.output<typeof updateMaintenancePlanSchema>,
  ) {
    return this.plans.update(req.flowera, id, body);
  }

  @TenantAccess('maintenance.write')
  @Post(':id/generate')
  @HttpCode(200)
  generateNow(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.plans.generateNow(req.flowera, id);
  }

  @TenantAccess('maintenance.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.plans.remove(req.flowera, id);
  }
}
