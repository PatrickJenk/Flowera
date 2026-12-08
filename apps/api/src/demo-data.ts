/**
 * Synthetische Demodaten für zwei Mandanten. Alle Personen, Firmen und Adressen
 * sind erfunden und als Demo gekennzeichnet (is_demo, Domain .example).
 */
import { addDays, toDbDate, todayInZurich } from './common/dates.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { addMember, provisionTenant } from './tenancy/provision.js';

type Person = { email: string; displayName: string };
type DemoTime = { email: string; daysAgo: number; minutes: number; description: string; status: 'draft' | 'submitted' | 'approved' };

interface DemoTenant {
  name: string;
  slug: string;
  templateKey: 'energy' | 'engineering';
  brandColor: string;
  admin: Person;
  members: Array<Person & { role: 'member' | 'viewer' }>;
  companies: Array<{ name: string; city: string; postalCode: string; street: string; persons: Array<{ name: string; email: string }> }>;
  projects: Array<{
    number: string;
    name: string;
    status: 'planned' | 'active' | 'completed';
    /** Name einer Demo-Firma. */
    customer: string;
    /** Eigene Zeit: E-Mail, Tage vor heute, Minuten, Status. */
    time: DemoTime[];
  }>;
  /** Anlagen in Reihenfolge; `parent` verweist auf die Nummer einer vorher definierten Anlage. */
  assets?: Array<{
    number: string;
    name: string;
    type: 'substation' | 'transformer_station' | 'transformer' | 'switchgear' | 'cable' | 'pv_plant';
    parent?: string;
    status?: 'planned' | 'in_operation' | 'out_of_service';
    city?: string;
    latitude?: number;
    longitude?: number;
    manufacturer?: string;
  }>;
  /** Instandhaltungsaufträge; `asset` verweist auf eine Anlagennummer, Fälligkeit relativ zu heute. */
  maintenance?: Array<{
    title: string;
    asset: string;
    type: 'inspection' | 'preventive' | 'corrective' | 'fault';
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    dueInDays: number;
    assignee?: string;
    status?: 'open' | 'planned' | 'in_progress' | 'completed';
    resultNote?: string;
    /** Auf den Auftrag gebuchte Zeit (ADR 0015). */
    time?: DemoTime[];
  }>;
  /** Wartungspläne; Start relativ zu heute. Der Hintergrundjob erzeugt fällige Aufträge. */
  plans?: Array<{
    title: string;
    asset: string;
    type: 'inspection' | 'preventive';
    intervalValue: number;
    intervalUnit: 'week' | 'month' | 'year';
    startInDays: number;
    leadDays: number;
    assignee?: string;
    active?: boolean;
  }>;
  /** Aufgaben; `project` verweist auf eine Projektnummer, Fälligkeit relativ zu heute. */
  tasks?: Array<{
    title: string;
    assignee?: string;
    project?: string;
    dueInDays?: number;
    priority?: 'low' | 'normal' | 'high';
    status?: 'open' | 'in_progress' | 'done';
  }>;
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
    projects: [
      {
        number: 'P-2026-001',
        name: 'Ersatz Trafostation Musterdorf (Demo)',
        status: 'active',
        customer: 'Demo Netzbau AG',
        time: [
          { email: 'marco.brunner@demo-energie.example', daysAgo: 6, minutes: 480, description: 'Demontage Altanlage', status: 'approved' },
          {
            email: 'marco.brunner@demo-energie.example',
            daysAgo: 2,
            minutes: 270,
            description: 'Montage Schaltanlage',
            status: 'submitted',
          },
          { email: 'marco.brunner@demo-energie.example', daysAgo: 1, minutes: 90, description: 'Dokumentation', status: 'draft' },
          {
            email: 'nora.berger@beratung.example',
            daysAgo: 3,
            minutes: 120,
            description: 'Abnahmeprotokoll vorbereiten',
            status: 'submitted',
          },
        ],
      },
      { number: 'P-2026-002', name: 'Kabelersatz Beispielweg (Demo)', status: 'planned', customer: 'Demo Netzbau AG', time: [] },
      {
        number: 'P-2025-014',
        name: 'Revision Transformator T2 (Demo)',
        status: 'completed',
        customer: 'Demo Trafoservice GmbH',
        time: [
          {
            email: 'marco.brunner@demo-energie.example',
            daysAgo: 40,
            minutes: 360,
            description: 'Ölprobe und Revision',
            status: 'approved',
          },
        ],
      },
    ],
    // Erfundene Anlagen und Koordinaten (Raum Bern, gerundet), keine realen Netzdaten.
    assets: [
      { number: 'UW-01', name: 'Unterwerk Musterdorf (Demo)', type: 'substation', city: 'Musterdorf', latitude: 46.95, longitude: 7.44 },
      {
        number: 'UW-01.SA1',
        name: 'Schaltanlage 16 kV (Demo)',
        type: 'switchgear',
        parent: 'UW-01',
        manufacturer: 'Beispiel Schaltbau AG',
      },
      {
        number: 'TS-101',
        name: 'Trafostation Dorfplatz (Demo)',
        type: 'transformer_station',
        parent: 'UW-01',
        city: 'Musterdorf',
        latitude: 46.951,
        longitude: 7.442,
      },
      {
        number: 'TS-101.T1',
        name: 'Transformator T1 630 kVA (Demo)',
        type: 'transformer',
        parent: 'TS-101',
        manufacturer: 'Beispiel Trafo GmbH',
      },
      {
        number: 'TS-102',
        name: 'Trafostation Schulhaus (Demo)',
        type: 'transformer_station',
        parent: 'UW-01',
        status: 'planned',
        city: 'Musterdorf',
      },
      { number: 'KA-2001', name: 'Kabel Dorfplatz–Schulhaus (Demo)', type: 'cable', parent: 'TS-101' },
      { number: 'PV-01', name: 'PV-Anlage Werkhof (Demo)', type: 'pv_plant', city: 'Musterdorf', latitude: 46.948, longitude: 7.437 },
    ],
    maintenance: [
      {
        title: 'Jahresinspektion Trafostation (Demo)',
        asset: 'TS-101',
        type: 'inspection',
        dueInDays: -3,
        assignee: 'marco.brunner@demo-energie.example',
        status: 'planned',
      },
      { title: 'Ölprobe Transformator T1 (Demo)', asset: 'TS-101.T1', type: 'preventive', dueInDays: 14, status: 'open' },
      {
        title: 'Störung Schutzrelais (Demo)',
        asset: 'UW-01.SA1',
        type: 'fault',
        priority: 'urgent',
        dueInDays: 1,
        assignee: 'marco.brunner@demo-energie.example',
        status: 'in_progress',
      },
      {
        title: 'Reinigung PV-Module (Demo)',
        asset: 'PV-01',
        type: 'preventive',
        priority: 'low',
        dueInDays: -20,
        assignee: 'marco.brunner@demo-energie.example',
        status: 'completed',
        resultNote: 'Module gereinigt, keine Schäden festgestellt.',
        time: [
          {
            email: 'marco.brunner@demo-energie.example',
            daysAgo: 21,
            minutes: 240,
            description: 'Module gereinigt, Feld A',
            status: 'approved',
          },
          {
            email: 'marco.brunner@demo-energie.example',
            daysAgo: 20,
            minutes: 150,
            description: 'Module gereinigt, Feld B',
            status: 'approved',
          },
        ],
      },
    ],
    plans: [
      {
        title: 'Jahresinspektion Unterwerk (Demo)',
        asset: 'UW-01',
        type: 'inspection',
        intervalValue: 1,
        intervalUnit: 'year',
        startInDays: 20,
        leadDays: 30,
        assignee: 'marco.brunner@demo-energie.example',
      },
      {
        title: 'Ölprobe Transformator T1 (Demo)',
        asset: 'TS-101.T1',
        type: 'preventive',
        intervalValue: 6,
        intervalUnit: 'month',
        startInDays: 10,
        leadDays: 14,
      },
      {
        title: 'Sichtkontrolle PV-Anlage (Demo)',
        asset: 'PV-01',
        type: 'inspection',
        intervalValue: 1,
        intervalUnit: 'month',
        startInDays: 25,
        leadDays: 7,
        assignee: 'marco.brunner@demo-energie.example',
      },
      {
        title: 'Thermografie Schaltanlage (Demo)',
        asset: 'UW-01.SA1',
        type: 'inspection',
        intervalValue: 2,
        intervalUnit: 'year',
        startInDays: 60,
        leadDays: 30,
        active: false,
      },
    ],
    tasks: [
      {
        title: 'Offerte Trafoservice einholen (Demo)',
        assignee: 'marco.brunner@demo-energie.example',
        project: 'P-2026-001',
        dueInDays: 5,
        priority: 'high',
      },
      {
        title: 'Baugesuch Kabelersatz prüfen (Demo)',
        assignee: 'marco.brunner@demo-energie.example',
        project: 'P-2026-002',
        dueInDays: -2,
        status: 'in_progress',
      },
      { title: 'Schlüsselliste Trafostationen aktualisieren (Demo)', assignee: 'anna.keller@demo-energie.example', dueInDays: 10 },
      { title: 'Sicherheitsschulung planen (Demo)', priority: 'low' },
      {
        title: 'Abnahmeprotokoll ablegen (Demo)',
        assignee: 'marco.brunner@demo-energie.example',
        project: 'P-2025-014',
        dueInDays: -7,
        status: 'done',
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
    projects: [
      {
        number: '24-117',
        name: 'Tragwerk Wohnüberbauung Seeblick (Demo)',
        status: 'active',
        customer: 'Demo Bauherrschaft AG',
        time: [
          {
            email: 'sara.huber@demo-ingenieure.example',
            daysAgo: 4,
            minutes: 420,
            description: 'Statische Berechnung Decke 2.OG',
            status: 'submitted',
          },
          { email: 'sara.huber@demo-ingenieure.example', daysAgo: 1, minutes: 180, description: 'Bewehrungsplan', status: 'draft' },
        ],
      },
    ],
    tasks: [
      {
        title: 'Lastannahmen mit Architektur abstimmen (Demo)',
        assignee: 'sara.huber@demo-ingenieure.example',
        project: '24-117',
        dueInDays: 3,
        priority: 'high',
      },
      {
        title: 'Honorarofferte Seeblick nachführen (Demo)',
        assignee: 'ivo.meier@demo-ingenieure.example',
        project: '24-117',
        dueInDays: -1,
      },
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
      const companyIds = new Map<string, string>();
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
        companyIds.set(company.name, created.id);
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
      const reviewer = await tx.user.findUniqueOrThrow({ where: { email: demo.admin.email } });
      const today = todayInZurich();
      for (const project of demo.projects) {
        const created = await tx.project.create({
          data: {
            tenantId: tenant.id,
            number: project.number,
            name: project.name,
            status: project.status,
            customerId: companyIds.get(project.customer) ?? null,
            startDate: toDbDate(addDays(today, -60)),
            isDemo: true,
          },
        });
        for (const entry of project.time) {
          const user = await tx.user.findUniqueOrThrow({ where: { email: entry.email } });
          // Freigegebene Einträge werden direkt mit Prüfer angelegt (Trigger verbietet spätere Änderungen).
          await tx.timeEntry.create({
            data: {
              tenantId: tenant.id,
              projectId: created.id,
              userId: user.id,
              date: toDbDate(addDays(today, -entry.daysAgo)),
              minutes: entry.minutes,
              description: entry.description,
              status: entry.status,
              ...(entry.status === 'approved' ? { reviewedById: reviewer.id, reviewedAt: new Date() } : {}),
              isDemo: true,
            },
          });
        }
      }
      const assetIds = new Map<string, string>();
      for (const asset of demo.assets ?? []) {
        const created = await tx.asset.create({
          data: {
            tenantId: tenant.id,
            number: asset.number,
            name: asset.name,
            type: asset.type,
            status: asset.status ?? 'in_operation',
            parentId: asset.parent ? assetIds.get(asset.parent)! : null,
            city: asset.city ?? null,
            latitude: asset.latitude ?? null,
            longitude: asset.longitude ?? null,
            manufacturer: asset.manufacturer ?? null,
            isDemo: true,
          },
        });
        assetIds.set(asset.number, created.id);
      }
      let sequence = 0;
      for (const order of demo.maintenance ?? []) {
        const assignee = order.assignee ? await tx.user.findUniqueOrThrow({ where: { email: order.assignee } }) : null;
        const target = order.status ?? 'open';
        const created = await tx.maintenanceOrder.create({
          data: {
            tenantId: tenant.id,
            sequence: ++sequence,
            title: order.title,
            type: order.type,
            priority: order.priority ?? 'normal',
            status: target === 'planned' ? 'planned' : 'open',
            assetId: assetIds.get(order.asset)!,
            assigneeId: assignee?.id ?? null,
            dueDate: toDbDate(addDays(todayInZurich(), order.dueInDays)),
            isDemo: true,
          },
        });
        // Statuswechsel über den erlaubten Ablauf (Datenbank-Trigger).
        if (target === 'in_progress' || target === 'completed') {
          await tx.maintenanceOrder.update({ where: { id: created.id }, data: { status: 'in_progress' } });
        }
        if (target === 'completed') {
          await tx.maintenanceOrder.update({
            where: { id: created.id },
            data: { status: 'completed', completedAt: new Date(), completedById: assignee!.id, resultNote: order.resultNote ?? 'Erledigt' },
          });
        }
        for (const entry of order.time ?? []) {
          const user = await tx.user.findUniqueOrThrow({ where: { email: entry.email } });
          await tx.timeEntry.create({
            data: {
              tenantId: tenant.id,
              maintenanceOrderId: created.id,
              userId: user.id,
              date: toDbDate(addDays(todayInZurich(), -entry.daysAgo)),
              minutes: entry.minutes,
              description: entry.description,
              status: entry.status,
              ...(entry.status === 'approved' ? { reviewedById: reviewer.id, reviewedAt: new Date() } : {}),
              isDemo: true,
            },
          });
        }
      }
      for (const plan of demo.plans ?? []) {
        const assignee = plan.assignee ? await tx.user.findUniqueOrThrow({ where: { email: plan.assignee } }) : null;
        const start = toDbDate(addDays(todayInZurich(), plan.startInDays));
        await tx.maintenancePlan.create({
          data: {
            tenantId: tenant.id,
            title: plan.title,
            type: plan.type,
            assetId: assetIds.get(plan.asset)!,
            assigneeId: assignee?.id ?? null,
            intervalValue: plan.intervalValue,
            intervalUnit: plan.intervalUnit,
            startDate: start,
            nextDueDate: start,
            leadDays: plan.leadDays,
            active: plan.active ?? true,
            isDemo: true,
          },
        });
      }
      const projectIds = new Map(
        (await tx.project.findMany({ where: { tenantId: tenant.id }, select: { id: true, number: true } })).map((p) => [p.number, p.id]),
      );
      for (const task of demo.tasks ?? []) {
        const assignee = task.assignee ? await tx.user.findUniqueOrThrow({ where: { email: task.assignee } }) : null;
        const done = task.status === 'done';
        await tx.task.create({
          data: {
            tenantId: tenant.id,
            title: task.title,
            priority: task.priority ?? 'normal',
            status: task.status ?? 'open',
            dueDate: task.dueInDays === undefined ? null : toDbDate(addDays(todayInZurich(), task.dueInDays)),
            assigneeId: assignee?.id ?? null,
            projectId: task.project ? projectIds.get(task.project)! : null,
            createdById: reviewer.id,
            completedAt: done ? new Date() : null,
            completedById: done ? (assignee?.id ?? reviewer.id) : null,
            isDemo: true,
          },
        });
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
