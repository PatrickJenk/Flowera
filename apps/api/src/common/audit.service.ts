import { Inject, Injectable, Logger } from '@nestjs/common';
import { PlatformDb, type Tx } from '../db/db.service.js';
import type { FloweraRequestContext } from './request-context.js';

export interface AuditInput {
  action: string;
  objectType: string;
  objectId?: string | null;
  result?: 'success' | 'denied' | 'failure';
  /** Nur IDs und technische Metadaten, keine fachlichen Inhalte oder Personendaten. */
  metadata?: Record<string, string | number | boolean | null | string[]>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(@Inject(PlatformDb) private readonly platform: PlatformDb) {}

  /** Mandanten-Audit in derselben Transaktion wie die fachliche Änderung. */
  async tenant(tx: Tx, ctx: FloweraRequestContext, input: AuditInput): Promise<void> {
    if (!ctx.tenant) throw new Error('Audit ohne Mandantenkontext');
    await tx.auditEvent.create({
      data: {
        scope: 'tenant',
        tenantId: ctx.tenant.id,
        actorUserId: ctx.user?.id ?? null,
        requestId: ctx.requestId,
        action: input.action,
        objectType: input.objectType,
        objectId: input.objectId ?? null,
        result: input.result ?? 'success',
        metadata: input.metadata ?? {},
      },
    });
  }

  /**
   * Mandanten-Audit ausserhalb einer Anfrage mit Mandantenkontext, z. B. Wartungspläne.
   * Ohne `userId` gilt das Ereignis als automatischer Vorgang (keine Person).
   */
  async tenantSystem(tx: Tx, actor: { tenantId: string; requestId: string; userId?: string }, input: AuditInput): Promise<void> {
    await tx.auditEvent.create({
      data: {
        scope: 'tenant',
        tenantId: actor.tenantId,
        actorUserId: actor.userId ?? null,
        requestId: actor.requestId,
        action: input.action,
        objectType: input.objectType,
        objectId: input.objectId ?? null,
        result: input.result ?? 'success',
        metadata: input.metadata ?? {},
      },
    });
  }

  /** Plattform-Audit (Studio, Anmeldung, verweigerte Zugriffe). */
  async platformEvent(
    ctx: Pick<FloweraRequestContext, 'requestId'> & { user?: { id: string } },
    input: AuditInput & { tenantId?: string | null },
    tx?: Tx,
  ): Promise<void> {
    const write = (tx ?? this.platform.client).auditEvent.create({
      data: {
        scope: 'platform',
        tenantId: input.tenantId ?? null,
        actorUserId: ctx.user?.id ?? null,
        requestId: ctx.requestId,
        action: input.action,
        objectType: input.objectType,
        objectId: input.objectId ?? null,
        result: input.result ?? 'success',
        metadata: input.metadata ?? {},
      },
    });
    if (tx) {
      await write;
      return;
    }
    // Ausserhalb einer Transaktion darf ein Audit-Fehler die Antwort nicht verändern, wird aber geloggt.
    await write.catch((err: Error) => this.logger.error(`Audit fehlgeschlagen: ${input.action}: ${err.message}`));
  }
}
