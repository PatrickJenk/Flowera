import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createProjectSchema, projectQuerySchema, updateProjectSchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('Projekte')
@Controller('t/:slug/projects')
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @TenantAccess('projects.read')
  @Get()
  @ZodQuery(projectQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(projectQuerySchema)) query: z.output<typeof projectQuerySchema>) {
    return this.projects.list(req.flowera, query);
  }

  @TenantAccess('projects.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.projects.get(req.flowera, id);
  }

  @TenantAccess('projects.write')
  @Post()
  @ZodBody(createProjectSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createProjectSchema)) body: z.output<typeof createProjectSchema>) {
    return this.projects.create(req.flowera, body);
  }

  @TenantAccess('projects.write')
  @Patch(':id')
  @ZodBody(updateProjectSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateProjectSchema)) body: z.output<typeof updateProjectSchema>,
  ) {
    return this.projects.update(req.flowera, id, body);
  }

  @TenantAccess('projects.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.projects.remove(req.flowera, id);
  }
}
