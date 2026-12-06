import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import request from 'supertest';
import { createApp } from '../src/app.factory.js';
import { type AppConfig, loadConfig } from '../src/config.js';
import { seedDemoData } from '../src/demo-data.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

export const ORIGIN = 'http://localhost:3000';

export const urls = {
  owner: required('TEST_DATABASE_OWNER_URL'),
  app: required('TEST_DATABASE_APP_URL'),
  platform: required('TEST_DATABASE_PLATFORM_URL'),
};

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`${key} fehlt. Tests mit \`pnpm test\` starten.`);
  return value;
}

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    WEB_ORIGIN: ORIGIN,
    DATABASE_APP_URL: urls.app,
    DATABASE_PLATFORM_URL: urls.platform,
    FLOWERA_DEV_AUTH: 'enabled',
    RATE_LIMIT_PER_MINUTE: '100000',
    AUTH_RATE_LIMIT_PER_MINUTE: '100000',
    ...overrides,
  });
}

export function ownerClient(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: urls.owner }) });
}

/** Setzt alle Tabellen zurück und lädt die Demodaten neu. */
export async function resetDatabase(): Promise<void> {
  const prisma = ownerClient();
  try {
    await prisma.$executeRawUnsafe(
      'TRUNCATE audit_events, maintenance_orders, assets, tenant_config_versions, tenant_assets, time_entries, projects, contacts, memberships, tenant_modules, roles, sessions, tenants, users CASCADE',
    );
    await seedDemoData(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

export async function startApp(overrides: Record<string, string> = {}): Promise<INestApplication> {
  const app = await createApp(testConfig(overrides), process.env.TEST_LOG ? {} : { logger: false });
  await app.init();
  return app;
}

export type Agent = ReturnType<typeof request.agent>;

/** Meldet sich über den lokalen Testmodus an und liefert einen Agent mit Session-Cookie. */
export async function login(app: INestApplication, email: string): Promise<Agent> {
  const agent = request.agent(app.getHttpServer());
  await agent.post('/api/v1/auth/dev-login').set('Origin', ORIGIN).send({ email }).expect(204);
  return agent;
}

export const USERS = {
  studio: 'studio@flowera.example',
  energyAdmin: 'anna.keller@demo-energie.example',
  energyMember: 'marco.brunner@demo-energie.example',
  energyViewer: 'lea.graf@demo-energie.example',
  engineeringAdmin: 'ivo.meier@demo-ingenieure.example',
  consultant: 'nora.berger@beratung.example',
} as const;

export const E = '/api/v1/t/demo-energie';
export const I = '/api/v1/t/demo-ingenieure';
