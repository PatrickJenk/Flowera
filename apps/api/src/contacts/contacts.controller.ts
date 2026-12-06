import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { contactQuerySchema, createContactSchema, updateContactSchema } from '@flowera/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { TenantAccess } from '../access/access.decorators.js';
import { UuidPipe, ZodBody, ZodPipe, ZodQuery } from '../common/zod.js';
import { ContactsService } from './contacts.service.js';

@ApiTags('Kontakte')
@Controller('t/:slug/contacts')
export class ContactsController {
  constructor(@Inject(ContactsService) private readonly contacts: ContactsService) {}

  @TenantAccess('contacts.read')
  @Get()
  @ZodQuery(contactQuerySchema)
  list(@Req() req: Request, @Query(new ZodPipe(contactQuerySchema)) query: z.output<typeof contactQuerySchema>) {
    return this.contacts.list(req.flowera, query);
  }

  @TenantAccess('contacts.read')
  @Get(':id')
  get(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.contacts.get(req.flowera, id);
  }

  @TenantAccess('contacts.write')
  @Post()
  @ZodBody(createContactSchema)
  create(@Req() req: Request, @Body(new ZodPipe(createContactSchema)) body: z.output<typeof createContactSchema>) {
    return this.contacts.create(req.flowera, body);
  }

  @TenantAccess('contacts.write')
  @Patch(':id')
  @ZodBody(updateContactSchema)
  update(
    @Req() req: Request,
    @Param('id', UuidPipe) id: string,
    @Body(new ZodPipe(updateContactSchema)) body: z.output<typeof updateContactSchema>,
  ) {
    return this.contacts.update(req.flowera, id, body);
  }

  @TenantAccess('contacts.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: Request, @Param('id', UuidPipe) id: string) {
    return this.contacts.remove(req.flowera, id);
  }
}
