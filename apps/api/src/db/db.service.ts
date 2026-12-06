import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

function createClient(connectionString: string, applicationName: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, application_name: applicationName, max: 10 }) });
}

/**
 * Kontrollebene (Rolle flowera_platform): Identität, Sessions, Mandanten, Module.
 * Diese Rolle hat in der Datenbank keinen Zugriff auf Fachdaten.
 */
@Injectable()
export class PlatformDb implements OnModuleDestroy {
  readonly client: PrismaClient;
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.client = createClient(config.databasePlatformUrl, 'flowera-platform');
  }
  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}

/**
 * Datenebene (Rolle flowera_app). Zugriff ausschliesslich über `run`, das den
 * Mandantenkontext transaktionslokal setzt. Ohne Kontext verweigert RLS jeden Zugriff.
 */
@Injectable()
export class TenantDb implements OnModuleDestroy {
  private readonly client: PrismaClient;
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.client = createClient(config.databaseAppUrl, 'flowera-app');
  }

  async run<T>(tenantId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    });
  }

  /** Nur für Tests: Zugriff ohne Mandantenkontext (RLS muss alles verbergen). */
  unscopedForTests(): PrismaClient {
    return this.client;
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
