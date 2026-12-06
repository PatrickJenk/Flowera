import { defineConfig } from 'prisma/config';

// Migrationen laufen mit der Eigentümerrolle (nicht mit den Laufzeitrollen).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_OWNER_URL ?? 'postgresql://invalid' },
});
