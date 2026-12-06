import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type UpdateMemberInput, paginationQuerySchema, roleInputSchema, updateMemberSchema } from '@flowera/contracts';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { sendAsset } from '../common/assets.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { TenantService } from './tenant.service.js';

@ApiTags('Mandant')
@Controller('t/:slug')
export class TenantController {
  constructor(@Inject(TenantService) private readonly tenant: TenantService) {}

  @TenantAccess()
  @Get('context')
  context(@Req() req: Request) {
    return this.tenant.context(req.flowera);
  }

  @TenantAccess()
  @Get('logo')
  async logo(@Req() req: Request, @Res() res: Response) {
    sendAsset(res, await this.tenant.logo(req.flowera));
  }

  @TenantAccess()
  @Get('dashboard')
  dashboard(@Req() req: Request) {
    return this.tenant.dashboard(req.flowera);
  }

  @TenantAccess('core.members.read')
  @Get('members')
  members(@Req() req: Request) {
    return this.tenant.members(req.flowera);
  }

  @TenantAccess('core.members.manage')
  @Patch('members/:id')
  @HttpCode(204)
  @ZodBody(updateMemberSchema)
  updateMember(@Req() req: Request, @Param('id', UuidPipe) id: string, @Body(new ZodPipe(updateMemberSchema)) body: UpdateMemberInput) {
    return this.tenant.updateMember(req.flowera, id, body);
  }

  @TenantAccess('core.roles.read')
  @Get('roles')
  roles(@Req() req: Request) {
    return this.tenant.roles(req.flowera);
  }

  @TenantAccess('core.roles.read')
  @Get('permissions')
  permissions() {
    return this.tenant.permissionCatalog();
  }

  @TenantAccess('core.roles.manage')
  @Post('roles')
  @ZodBody(roleInputSchema)
  createRole(@Req() req: Request, @Body(new ZodPipe(roleInputSchema)) body: z.output<typeof roleInputSchema>) {
    return this.tenant.createRole(req.flowera, body);
  }

  @TenantAccess('core.roles.manage')
  @Patch('roles/:id')
  @HttpCode(204)
  @ZodBody(roleInputSchema)
  updateRole(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(roleInputSchema)) body: z.output<typeof roleInputSchema>,
  ) {
    return this.tenant.updateRole(req.flowera, id, body);
  }

  @TenantAccess('core.roles.manage')
  @Delete('roles/:id')
  @HttpCode(204)
  deleteRole(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.tenant.deleteRole(req.flowera, id);
  }

  @TenantAccess('core.audit.read')
  @Get('audit-events')
  @ZodQuery(paginationQuerySchema)
  auditEvents(@Req() req: Request, @Query(new ZodPipe(paginationQuerySchema)) query: z.output<typeof paginationQuerySchema>) {
    return this.tenant.auditEvents(req.flowera, query.page, query.pageSize);
  }
}
