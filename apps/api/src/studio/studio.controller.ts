import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Patch, Post, Put, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  type AddMemberInput,
  type ModuleToggleInput,
  type UpdateTenantInput,
  addMemberSchema,
  previewConfigSchema,
  publishConfigSchema,
  restoreConfigSchema,
  createTenantSchema,
  moduleToggleSchema,
  updateTenantSchema,
} from '@flowera/contracts';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { PlatformAdmin } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe } from '../common/zod.js';
import { sendAsset } from '../common/assets.js';
import { ConfigService } from './config.service.js';
import { StudioService } from './studio.service.js';

const memberStatusSchema = z.object({ status: z.enum(['active', 'disabled']) });
const moduleKeyPipe = new ZodPipe(z.string().regex(/^[a-z][a-z0-9-]{0,40}$/, 'Ungültiger Modulschlüssel'));

@ApiTags('Flowera Studio')
@PlatformAdmin()
@Controller('studio')
export class StudioController {
  constructor(
    @Inject(StudioService) private readonly studio: StudioService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  @Get('tenants/:id/config')
  configState(@Param('id', UuidPipe) id: string) {
    return this.config.state(id);
  }

  @Post('tenants/:id/config/preview')
  @HttpCode(200)
  @ZodBody(previewConfigSchema)
  previewConfig(@Param('id', UuidPipe) id: string, @Body(new ZodPipe(previewConfigSchema)) body: z.output<typeof previewConfigSchema>) {
    return this.config.preview(id, body.config);
  }

  @Post('tenants/:id/config')
  @ZodBody(publishConfigSchema)
  publishConfig(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(publishConfigSchema)) body: z.output<typeof publishConfigSchema>,
  ) {
    return this.config.publish(req.flowera, id, body);
  }

  @Get('tenants/:id/config/versions/:version/preview')
  previewRestore(@Param('id', UuidPipe) id: string, @Param('version', ParseIntPipe) version: number) {
    return this.config.previewRestore(id, version);
  }

  @Post('tenants/:id/config/versions/:version/restore')
  @ZodBody(restoreConfigSchema)
  restoreConfig(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
    @Body(new ZodPipe(restoreConfigSchema)) body: z.output<typeof restoreConfigSchema>,
  ) {
    return this.config.restore(req.flowera, id, version, body);
  }

  @Post('tenants/:id/logo')
  @ApiConsumes('image/png', 'image/jpeg', 'image/webp')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  uploadLogo(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.config.uploadLogo(req.flowera, id, req.body);
  }

  @Get('tenants/:id/assets/:assetId')
  async asset(@Param('id', UuidPipe) id: string, @Param('assetId', UuidPipe) assetId: string, @Res() res: Response) {
    sendAsset(res, await this.config.asset(id, assetId));
  }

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
