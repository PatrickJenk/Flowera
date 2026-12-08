import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PlatformDb } from '../db/db.service.js';
import { MaintenancePlansService } from './maintenance-plans.service.js';

/**
 * Hintergrundjob im API-Prozess (keine zusätzlichen Dienste, keine Kosten): erzeugt fällige
 * Aufträge aus Wartungsplänen für alle aktiven Mandanten mit aktivem Modul Instandhaltung.
 * Die Mandantenliste kommt aus der Kontrollebene, die Erzeugung läuft je Mandant mit RLS.
 * Bei mehreren API-Instanzen ist das unkritisch: Zeilensperren und der eindeutige Teilindex
 * verhindern doppelte Aufträge.
 */
@Injectable()
export class MaintenanceScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Wartungsplaene');
  private timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PlatformDb) private readonly platform: PlatformDb,
    @Inject(MaintenancePlansService) private readonly plans: MaintenancePlansService,
  ) {}

  onApplicationBootstrap(): void {
    const minutes = this.config.maintenanceSchedulerMinutes;
    if (minutes === 0) return;
    // Kurz nach dem Start einmal, danach im festen Intervall.
    this.timers.push(setTimeout(() => void this.runOnce(), 10_000).unref());
    this.timers.push(setInterval(() => void this.runOnce(), minutes * 60_000).unref());
    this.logger.log(`Prüfung alle ${minutes} Minuten`);
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  /** Ein Durchlauf über alle Mandanten; Fehler eines Mandanten stoppen die übrigen nicht. */
  async runOnce(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let created = 0;
    try {
      const tenants = await this.platform.client.tenantModule.findMany({
        where: { moduleKey: 'maintenance', enabled: true, tenant: { status: 'active' } },
        select: { tenantId: true },
      });
      for (const { tenantId } of tenants) {
        try {
          const result = await this.plans.generateDue(tenantId, { requestId: `scheduler-${randomUUID()}` });
          created += result.created.length;
        } catch (err) {
          this.logger.error(`Mandant ${tenantId}: ${(err as Error).message}`);
        }
      }
      if (created > 0) this.logger.log(`${created} Aufträge erzeugt`);
    } catch (err) {
      this.logger.error(`Durchlauf fehlgeschlagen: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
    return created;
  }
}
