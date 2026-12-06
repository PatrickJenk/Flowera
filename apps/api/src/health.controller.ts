import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './access/access.decorators.js';
import { PlatformDb } from './db/db.service.js';

@ApiTags('Betrieb')
@Controller('health')
export class HealthController {
  constructor(@Inject(PlatformDb) private readonly db: PlatformDb) {}

  @Public()
  @Get()
  async health(): Promise<{ status: 'ok' }> {
    await this.db.client.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}
