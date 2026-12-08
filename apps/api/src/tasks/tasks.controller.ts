import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createTaskSchema, taskQuerySchema, updateTaskSchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { TasksService } from './tasks.service.js';

@ApiTags('Aufgaben')
@Controller('t/:slug/tasks')
export class TasksController {
  constructor(@Inject(TasksService) private readonly tasks: TasksService) {}

  @TenantAccess('tasks.read')
  @Get()
  @ZodQuery(taskQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(taskQuerySchema)) query: z.output<typeof taskQuerySchema>) {
    return this.tasks.list(req.flowera, query);
  }

  @TenantAccess('tasks.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.tasks.get(req.flowera, id);
  }

  @TenantAccess('tasks.write')
  @Post()
  @ZodBody(createTaskSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createTaskSchema)) body: z.output<typeof createTaskSchema>) {
    return this.tasks.create(req.flowera, body);
  }

  @TenantAccess('tasks.write')
  @Patch(':id')
  @ZodBody(updateTaskSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateTaskSchema)) body: z.output<typeof updateTaskSchema>,
  ) {
    return this.tasks.update(req.flowera, id, body);
  }

  @TenantAccess('tasks.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.tasks.remove(req.flowera, id);
  }
}
