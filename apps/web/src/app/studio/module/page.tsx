import type { IndustryTemplate, ModuleManifest } from '@flowera/module-registry';
import { Badge, Card, PageHeader, Table, Td, Th } from '@flowera/ui';
import type { Metadata } from 'next';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Module Registry' };

const CATEGORY: Record<string, string> = { core: 'Kern', business: 'Business', energy: 'Energie' };

export default async function ModulesPage() {
  const result = await apiGet<{ modules: ModuleManifest[]; templates: IndustryTemplate[] }>('/studio/modules');
  if (!result.ok) return <ErrorPage status={result.status} />;
  const { modules, templates } = result.data;
  const names = new Map(modules.map((m) => [m.key, m.name]));
  return (
    <>
      <PageHeader
        eyebrow="Flowera Studio"
        title="Module Registry"
        description="Alle Module mit Version, Abhängigkeiten und Berechtigungen. Geplante Module sind noch nicht aktivierbar."
      />
      <Card>
        <Table caption="Module">
          <thead>
            <tr>
              <Th>Modul</Th>
              <Th>Kategorie</Th>
              <Th>Status</Th>
              <Th className="hidden md:table-cell">Abhängigkeiten</Th>
              <Th className="hidden lg:table-cell">Berechtigungen</Th>
            </tr>
          </thead>
          <tbody>
            {modules.map((m) => (
              <tr key={m.key}>
                <Td>
                  <span className="block font-medium">{m.name}</span>
                  <span className="block font-mono text-xs text-muted">
                    {m.key} · v{m.version}
                  </span>
                </Td>
                <Td className="text-muted">{CATEGORY[m.category] ?? m.category}</Td>
                <Td>{m.status === 'available' ? <Badge tone="success">Verfügbar</Badge> : <Badge>Geplant</Badge>}</Td>
                <Td className="hidden text-muted md:table-cell">{m.dependencies.map((d) => names.get(d) ?? d).join(', ') || '–'}</Td>
                <Td className="hidden lg:table-cell">
                  <ul className="flex flex-wrap gap-1">
                    {m.permissions.length === 0 ? (
                      <li className="text-muted">–</li>
                    ) : (
                      m.permissions.map((p) => (
                        <li key={p.key}>
                          <Badge>{p.label}</Badge>
                        </li>
                      ))
                    )}
                  </ul>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <h2 className="mt-8 mb-3 text-lg font-semibold">Branchenvorlagen</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {templates.map((t) => (
          <Card key={t.key} title={t.name} actions={<span className="font-mono text-xs text-muted">v{t.version}</span>}>
            <ul className="flex flex-wrap gap-1.5">
              {t.modules.map((key) => (
                <li key={key}>
                  <Badge>{names.get(key) ?? key}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
