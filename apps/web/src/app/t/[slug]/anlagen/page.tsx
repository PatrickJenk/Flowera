import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS, type Asset, type AssetTreeNode, type Paginated } from '@flowera/contracts';
import { Alert, Badge, Card, EmptyState, Input, PageHeader, Select, Table, Td, Th, buttonClass } from '@flowera/ui';
import { Cable, Plus, Search, Upload } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { AssetStatusBadge } from '@/components/status-badges';
import { formatNumber } from '@/lib/format';
import { apiGet } from '@/lib/server-api';
import { can, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Anlagen' };

type Search = { q?: string; type?: string; status?: string; page?: string };

export default async function AssetsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const filtered = Boolean(search.q || search.type || search.status);
  const ctx = await getTenantContext(slug);
  const canWrite = ctx.ok && can(ctx.data, 'assets.write');
  const base = `/t/${slug}/anlagen`;

  const header = (
    <PageHeader
      title="Anlagen"
      description="Technisches Anlagenregister mit Hierarchie und Standort."
      actions={
        canWrite && (
          <div className="flex flex-wrap gap-2">
            <Link href={`${base}/import`} className={buttonClass('secondary')}>
              <Upload className="size-4" aria-hidden />
              Importieren
            </Link>
            <Link href={`${base}/neu`} className={buttonClass('primary')}>
              <Plus className="size-4" aria-hidden />
              Neue Anlage
            </Link>
          </div>
        )
      }
    />
  );

  const filters = (
    <form className="mb-4 flex flex-wrap items-end gap-3" role="search" aria-label="Anlagen filtern">
      <div className="min-w-56 flex-1">
        <label htmlFor="q" className="mb-1.5 block text-sm font-medium">
          Suche
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <Input id="q" name="q" defaultValue={search.q} placeholder="Nummer, Bezeichnung, Ort oder Seriennummer" className="pl-9" />
        </div>
      </div>
      <div>
        <label htmlFor="type" className="mb-1.5 block text-sm font-medium">
          Typ
        </label>
        <Select id="type" name="type" defaultValue={search.type ?? ''}>
          <option value="">Alle</option>
          {Object.entries(ASSET_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <label htmlFor="status" className="mb-1.5 block text-sm font-medium">
          Status
        </label>
        <Select id="status" name="status" defaultValue={search.status ?? ''}>
          <option value="">Alle</option>
          {Object.entries(ASSET_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <button type="submit" className={buttonClass('secondary')}>
        Anwenden
      </button>
      {filtered && (
        <Link href={base} className={buttonClass('ghost')}>
          Zurücksetzen
        </Link>
      )}
    </form>
  );

  const empty = (
    <EmptyState
      icon={<Cable className="size-8" />}
      title={filtered ? 'Keine Treffer' : 'Noch keine Anlagen'}
      description={filtered ? 'Passen Sie Suche oder Filter an.' : 'Erfassen Sie die erste Anlage, z. B. ein Unterwerk.'}
      action={
        !filtered && canWrite ? (
          <Link href={`${base}/neu`} className={buttonClass('primary')}>
            Anlage erfassen
          </Link>
        ) : undefined
      }
    />
  );

  // Ohne Filter: Baumansicht über alle Anlagen. Mit Filter: flache, seitenweise Liste.
  if (!filtered) {
    const result = await apiGet<{ nodes: AssetTreeNode[]; truncated: boolean }>(`/t/${slug}/assets/tree`);
    if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
    const { nodes, truncated } = result.data;
    return (
      <>
        {header}
        <Card>
          {filters}
          {truncated && (
            <div className="mb-4">
              <Alert tone="warning">Es werden nur die ersten 2000 Anlagen angezeigt. Bitte Suche oder Filter verwenden.</Alert>
            </div>
          )}
          {nodes.length === 0 ? (
            empty
          ) : (
            <Table caption={`Anlagenbaum, ${nodes.length} Anlagen`}>
              <thead>
                <tr>
                  <Th>Anlage</Th>
                  <Th>Typ</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((n) => (
                  <tr key={n.id} className="hover:bg-surface-muted">
                    <Td>
                      <span className="flex items-baseline gap-2" style={{ paddingLeft: `${n.depth * 1.25}rem` }}>
                        {n.depth > 0 && (
                          <span className="text-subtle" aria-hidden>
                            └
                          </span>
                        )}
                        <span className="sr-only">Ebene {n.depth + 1}: </span>
                        <span className="font-mono text-xs text-muted">{n.number}</span>
                        <Link href={`${base}/${n.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                          {n.name}
                        </Link>
                      </span>
                    </Td>
                    <Td className="text-muted">{ASSET_TYPE_LABELS[n.type]}</Td>
                    <Td>
                      <AssetStatusBadge status={n.status} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </>
    );
  }

  const query = new URLSearchParams();
  for (const key of ['q', 'type', 'status', 'page'] as const) if (search[key]) query.set(key, search[key]!);
  const result = await apiGet<Paginated<Asset>>(`/t/${slug}/assets?${query}`);
  if (!result.ok) return <ErrorPage status={result.status} message={result.error.message} />;
  const { items, total, page, pageSize } = result.data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (p: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(p));
    return `${base}?${next}`;
  };

  return (
    <>
      {header}
      <Card>
        {filters}
        {items.length === 0 ? (
          empty
        ) : (
          <>
            <Table caption={`Anlagen, ${total} Treffer`}>
              <thead>
                <tr>
                  <Th>Nummer</Th>
                  <Th>Anlage</Th>
                  <Th>Typ</Th>
                  <Th>Status</Th>
                  <Th className="hidden md:table-cell">Übergeordnet</Th>
                  <Th className="hidden lg:table-cell">Ort</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-muted">
                    <Td className="whitespace-nowrap font-mono text-xs text-muted">{a.number}</Td>
                    <Td>
                      <Link href={`${base}/${a.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {a.name}
                      </Link>
                      {a.isDemo && (
                        <span className="ml-2">
                          <Badge>Demo</Badge>
                        </span>
                      )}
                    </Td>
                    <Td className="text-muted">{ASSET_TYPE_LABELS[a.type]}</Td>
                    <Td>
                      <AssetStatusBadge status={a.status} />
                    </Td>
                    <Td className="hidden text-muted md:table-cell">{a.parent ? `${a.parent.number} · ${a.parent.name}` : '–'}</Td>
                    <Td className="hidden text-muted lg:table-cell">{a.city ?? '–'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <nav aria-label="Seiten" className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>
                {formatNumber(total)} Treffer · Seite {page} von {pages}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link className={buttonClass('secondary', 'sm')} href={pageHref(page - 1)}>
                    Zurück
                  </Link>
                )}
                {page < pages && (
                  <Link className={buttonClass('secondary', 'sm')} href={pageHref(page + 1)}>
                    Weiter
                  </Link>
                )}
              </span>
            </nav>
          </>
        )}
      </Card>
    </>
  );
}
