'use client';
import type { Member } from '@flowera/contracts';
import { Alert, Badge, Button, Select, Table, Td, Th } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';
import { formatDate } from '@/lib/format';

interface Props {
  slug: string;
  members: Member[];
  roles: Array<{ id: string; name: string }>;
  manage: boolean;
  selfId: string;
}

export function MembersTable({ slug, members, roles, manage, selfId }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  async function update(member: Member, body: { roleId?: string; status?: 'active' | 'disabled' }) {
    setBusy(member.id);
    setFeedback(null);
    try {
      await apiSend('PATCH', `/t/${slug}/members/${member.id}`, body);
      setFeedback({ tone: 'success', text: `${member.displayName} wurde aktualisiert.` });
      router.refresh();
    } catch (err) {
      setFeedback({ tone: 'danger', text: err instanceof ApiClientError ? err.message : 'Aktualisierung fehlgeschlagen' });
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}
      <Table caption="Benutzer">
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Rolle</Th>
            <Th>Status</Th>
            <Th className="hidden md:table-cell">Seit</Th>
            {manage && (
              <Th>
                <span className="sr-only">Aktionen</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {members.map((m) => {
            const self = m.userId === selfId;
            return (
              <tr key={m.id}>
                <Td>
                  <span className="block font-medium">
                    {m.displayName}
                    {self && <span className="text-muted"> (Sie)</span>}
                  </span>
                  <span className="block text-xs text-muted">{m.email}</span>
                </Td>
                <Td>
                  {manage && !self ? (
                    <Select
                      aria-label={`Rolle von ${m.displayName}`}
                      value={m.roleId}
                      disabled={busy === m.id}
                      onChange={(e) => update(m, { roleId: e.target.value })}
                      className="h-9 w-48"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    m.roleName
                  )}
                </Td>
                <Td>{m.status === 'active' ? <Badge tone="success">Aktiv</Badge> : <Badge tone="neutral">Deaktiviert</Badge>}</Td>
                <Td className="hidden text-muted md:table-cell">{formatDate(m.createdAt)}</Td>
                {manage && (
                  <Td className="text-right">
                    {!self && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === m.id}
                        onClick={() => update(m, { status: m.status === 'active' ? 'disabled' : 'active' })}
                      >
                        {m.status === 'active' ? 'Deaktivieren' : 'Aktivieren'}
                      </Button>
                    )}
                  </Td>
                )}
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
