import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AUTH_RATE_LIMIT } from './access/access.decorators.js';
import { AccessGuard } from './access/access.guard.js';
import { AuthController } from './auth/auth.controller.js';
import { OidcService } from './auth/oidc.service.js';
import { SessionService } from './auth/session.service.js';
import { AuditService } from './common/audit.service.js';
import { AllExceptionsFilter } from './common/exception.filter.js';
import { APP_CONFIG, type AppConfig } from './config.js';
import { ContactsController } from './contacts/contacts.controller.js';
import { ContactsService } from './contacts/contacts.service.js';
import { PlatformDb, TenantDb } from './db/db.service.js';
import { AssetsController } from './assets/assets.controller.js';
import { AssetImportService } from './assets/asset-import.service.js';
import { AssetsService } from './assets/assets.service.js';
import { MaintenanceController } from './maintenance/maintenance.controller.js';
import { MaintenanceService } from './maintenance/maintenance.service.js';
import { MaintenancePlansController } from './maintenance/maintenance-plans.controller.js';
import { MaintenancePlansService } from './maintenance/maintenance-plans.service.js';
import { MaintenanceScheduler } from './maintenance/maintenance-scheduler.js';
import { HealthController } from './health.controller.js';
import { ProjectsController } from './projects/projects.controller.js';
import { ProjectsService } from './projects/projects.service.js';
import { SearchController } from './search/search.controller.js';
import { SearchService } from './search/search.service.js';
import { TasksController } from './tasks/tasks.controller.js';
import { TasksService } from './tasks/tasks.service.js';
import { StudioController } from './studio/studio.controller.js';
import { ConfigService } from './studio/config.service.js';
import { StudioService } from './studio/studio.service.js';
import { TenantController } from './tenant/tenant.controller.js';
import { TenantService } from './tenant/tenant.service.js';
import { TimeController } from './time/time.controller.js';
import { TimeService } from './time/time.service.js';

@Module({})
export class AppModule {
  static forConfig(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ThrottlerModule.forRoot([
          { name: 'default', ttl: 60_000, limit: config.rateLimitPerMinute },
          {
            name: 'auth',
            ttl: 60_000,
            limit: config.authRateLimitPerMinute,
            skipIf: (context) => Reflect.getMetadata(AUTH_RATE_LIMIT, context.getHandler()) !== true,
          },
        ]),
      ],
      controllers: [
        HealthController,
        AuthController,
        StudioController,
        TenantController,
        ContactsController,
        ProjectsController,
        TimeController,
        AssetsController,
        MaintenanceController,
        MaintenancePlansController,
        TasksController,
        SearchController,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        PlatformDb,
        TenantDb,
        AuditService,
        SessionService,
        OidcService,
        StudioService,
        ConfigService,
        TenantService,
        ContactsService,
        ProjectsService,
        TimeService,
        AssetsService,
        AssetImportService,
        MaintenanceService,
        MaintenancePlansService,
        MaintenanceScheduler,
        TasksService,
        SearchService,
        // Reihenfolge: zuerst Rate Limit, danach Zugriffskontrolle.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    };
  }
}
