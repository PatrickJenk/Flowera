/** Lädt die Demodaten. Läuft mit der Eigentümerrolle und nur ausserhalb der Produktion. */
import { PrismaPg } from '@prisma/adapter-pg';
import { seedDemoData } from './demo-data.js';
import { PrismaClient } from './generated/prisma/client.js';

if (process.env.NODE_ENV === 'production') throw new Error('Seed ist in Produktion deaktiviert');
const url = process.env.DATABASE_OWNER_URL;
if (!url) throw new Error('DATABASE_OWNER_URL fehlt');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  await seedDemoData(prisma);
} finally {
  await prisma.$disconnect();
}
