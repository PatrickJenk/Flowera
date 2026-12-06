/**
 * Synthetische Demodaten für zwei Mandanten. Alle Personen, Firmen und Adressen
 * sind erfunden und als Demo gekennzeichnet (is_demo, Domain .example).
 */
import type { PrismaClient } from './generated/prisma/client.js';
import { addMember, provisionTenant } from './tenancy/provision.js';

type Person = { email: string; displayName: string };
interface DemoTenant {
  name: string;
  slug: string;
  templateKey: 'energy' | 'engineering';
  brandColor: string;
  admin: Person;
  members: Array<Person & { role: 'member' | 'viewer' }>;
  companies: Array<{ name: string; city: string; postalCode: string; street: string; persons: Array<{ name: string; email: string }> }>;
}

const DEMO_TENANTS: DemoTenant[] = [
  {
    name: 'Demo Energie AG',
    slug: 'demo-energie',
    templateKey: 'energy',
    brandColor: '#0F766E',
    admin: { email: 'anna.keller@demo-energie.example', displayName: 'Anna Keller (Demo)' },
    members: [
      { email: 'marco.brunner@demo-energie.example', displayName: 'Marco Brunner (Demo)', role: 'member' },
      { email: 'lea.graf@demo-energie.example', displayName: 'Lea Graf (Demo)', role: 'viewer' },
      { email: 'nora.berger@beratung.example', displayName: 'Nora Berger (Demo)', role: 'member' },
    ],
    companies: [
      {
        name: 'Demo Netzbau AG',
        city: 'Bern',
        postalCode: '3000',
        street: 'Musterweg 1',
        persons: [
          { name: 'Peter Demo', email: 'peter@netzbau.example' },
          { name: 'Sandra Beispiel', email: 'sandra@netzbau.example' },
        ],
      },
      {
        name: 'Demo Trafoservice GmbH',
        city: 'Thun',
        postalCode: '3600',
        street: 'Beispielstrasse 12',
        persons: [{ name: 'Urs Test', email: 'urs@trafoservice.example' }],
      },
    ],
  },
  {
    name: 'Demo Ingenieure GmbH',
    slug: 'demo-ingenieure',
    templateKey: 'engineering',
    brandColor: '#1E40AF',
    admin: { email: 'ivo.meier@demo-ingenieure.example', displayName: 'Ivo Meier (Demo)' },
    members: [
      { email: 'sara.huber@demo-ingenieure.example', displayName: 'Sara Huber (Demo)', role: 'member' },
      { email: 'nora.berger@beratung.example', displayName: 'Nora Berger (Demo)', role: 'viewer' },
    ],
    companies: [
      {
        name: 'Demo Bauherrschaft AG',
        city: 'Luzern',
        postalCode: '6000',
        street: 'Planweg 5',
        persons: [{ name: 'Claudia Muster', email: 'claudia@bauherr.example' }],
      },
      { name: 'Demo Architektur GmbH', city: 'Zug', postalCode: '6300', street: 'Skizzenplatz 3', persons: [] },
    ],
  },
];

export async function seedDemoData(prisma: PrismaClient): Promise<void> {
  await prisma.user.upsert({
    where: { email: 'studio@flowera.example' },
    create: { email: 'studio@flowera.example', displayName: 'Studio Admin (Demo)', isPlatformAdmin: true, isDemo: true },
    update: {},
  });
  for (const demo of DEMO_TENANTS) {
    if (await prisma.tenant.findUnique({ where: { slug: demo.slug } })) {
      console.log(`[seed] ${demo.slug} existiert bereits, übersprungen`);
      continue;
    }
    await prisma.$transaction(async (tx) => {
      const { tenant, roles } = await provisionTenant(tx, { ...demo, isDemo: true });
      for (const member of demo.members) await addMember(tx, tenant.id, member, roles.get(member.role)!, true);
      for (const company of demo.companies) {
        const created = await tx.contact.create({
          data: {
            tenantId: tenant.id,
            type: 'company',
            name: company.name,
            city: company.city,
            postalCode: company.postalCode,
            street: company.street,
            isDemo: true,
            notes: 'Demodaten',
          },
        });
        for (const person of company.persons) {
          await tx.contact.create({
            data: {
              tenantId: tenant.id,
              type: 'person',
              name: person.name,
              email: person.email,
              city: company.city,
              companyId: created.id,
              isDemo: true,
            },
          });
        }
      }
      await tx.auditEvent.create({
        data: {
          scope: 'platform',
          tenantId: tenant.id,
          action: 'tenant.seed',
          objectType: 'tenant',
          objectId: tenant.id,
          result: 'success',
          metadata: { demo: true },
        },
      });
    });
    console.log(`[seed] ${demo.name} angelegt`);
  }
}
