import type { AuditEvent, Paginated } from '@flowera/contracts';
import { Badge, EmptyState, Table, Td, Th, buttonClass } from '@flowera/ui';
import Link from 'next/link';
import { AUDIT_LABELS, formatDateTime } from '@/lib/format';

const RESULT = { success: ['success', 'Erfolgreich'], denied: ['danger', 'Verweigert'], failure: ['warning', 'Fehlgeschlagen'] } as const;

export function AuditTable({ data, baseHref }: { data: Paginated<AuditEvent> | { items: AuditEvent[] }; baseHref?: string }) {
  if (data.items.length === 0) return <EmptyState title="Keine Einträge" />;
  const paged = 'total' in data ? data : null;
  const pages = paged ? Math.max(1, Math.ceil(paged.total / paged.pageSize)) : 1;
  return (
    <>
      <Table caption="Audit Log">
        <thead>
          <tr>
            <Th>Zeitpunkt</Th>
            <Th>Aktion</Th>
            <Th className="hidden md:table-cell">Person</Th>
            <Th>Ergebnis</Th>
            <Th className="hidden lg:table-cell">Objekt</Th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((e) => {
            const [tone, label] = RESULT[e.result];
            return (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-muted">
                  <time dateTime={e.createdAt}>{formatDateTime(e.createdAt)}</time>
                </Td>
                <Td className="font-medium">{AUDIT_LABELS[e.action] ?? e.action}</Td>
                <Td className="hidden text-muted md:table-cell">{e.actor ?? 'System'}</Td>
                <Td>
                  <Badge tone={tone}>{label}</Badge>
                </Td>
                <Td className="hidden font-mono text-xs text-muted lg:table-cell">
                  {e.objectType}
                  {e.objectId ? ` · ${e.objectId.slice(0, 8)}` : ''}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {paged && baseHref && pages > 1 && (
        <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
          <span>
            Seite {paged.page} von {pages}
          </span>
          <span className="flex gap-2">
            {paged.page > 1 && (
              <Link className={buttonClass('secondary', 'sm')} href={`${baseHref}?page=${paged.page - 1}`}>
                Zurück
              </Link>
            )}
            {paged.page < pages && (
              <Link className={buttonClass('secondary', 'sm')} href={`${baseHref}?page=${paged.page + 1}`}>
                Weiter
              </Link>
            )}
          </span>
        </nav>
      )}
    </>
  );
}
