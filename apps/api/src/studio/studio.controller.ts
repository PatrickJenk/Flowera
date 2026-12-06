import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Put, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type AddMemberInput,
  type ModuleToggleInput,
  type UpdateTenantInput,
  addMemberSchema,
  createTenantSchema,
  moduleToggleSchema,
  updateTenantSchema,
} from '@flowera/contracts';
import type { Request } from 'express';
import { z } from 'zod';
import { PlatformAdmin } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe } from '../common/zod.js';
import { StudioService } from './studio.service.js';

const memberStatusSchema = z.object({ status: z.enum(['active', 'disabled']) });
const moduleKeyPipe = new ZodPipe(z.string().regex(/^[a-z][a-z0-9-]{0,40}$/, 'Ungültiger Modulschlüssel'));

@ApiTags('Flowera Studio')
@PlatformAdmin()
@Controller('studio')
export class StudioController {
  constructor(@Inject(StudioService) private readonly studio: StudioService) {}

  @Get('modules')
  modules() {
    return this.studio.moduleCatalog();
  }

  @Get('tenants')
  list() {
    return this.studio.listTenants();
  }

  @Post('tenants')
  @ZodBody(createTenantSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createTenantSchema)) body: z.output<typeof createTenantSchema>) {
    return this.studio.createTenant(req.flowera, body);
  }

  @Get('tenants/:id')
  detail(@Param('id', UuidPipe) id: string) {
    return this.studio.tenantDetail(id);
  }

  @Patch('tenants/:id')
  @HttpCode(204)
  @ZodBody(updateTenantSchema)
  update(@Req() req: Request, @Param('id', UuidPipe) id: string, @Body(new ZodPipe(updateTenantSchema)) body: UpdateTenantInput) {
    return this.studio.updateTenant(req.flowera, id, body);
  }

  @Put('tenants/:id/modules/:moduleKey')
  @HttpCode(204)
  @ZodBody(moduleToggleSchema)
  setModule(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Param('moduleKey', moduleKeyPipe) moduleKey: string,
    @Body(new ZodPipe(moduleToggleSchema)) body: ModuleToggleInput,
  ) {
    return this.studio.setModule(req.flowera, id, moduleKey, body.enabled);
  }

  @Post('tenants/:id/members')
  @ZodBody(addMemberSchema)
  addMember(@Req() req: Request, @Param('id', UuidPipe) id: string, @Body(new ZodPipe(addMemberSchema)) body: AddMemberInput) {
    return this.studio.addMember(req.flowera, id, body);
  }

  @Patch('tenants/:id/members/:membershipId')
  @HttpCode(204)
  @ZodBody(memberStatusSchema)
  setMemberStatus(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Param('membershipId', UuidPipe) membershipId: string,
    @Body(new ZodPipe(memberStatusSchema)) body: z.infer<typeof memberStatusSchema>,
  ) {
    return this.studio.setMemberStatus(req.flowera, id, membershipId, body.status);
  }
}
