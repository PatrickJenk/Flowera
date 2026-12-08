import { SEARCH_LIMIT, SEARCH_TYPE_LABELS, type SearchResult, type SearchType } from '@flowera/contracts';
import { Alert, Card, EmptyState, Input, PageHeader, buttonClass } from '@flowera/ui';
import { Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorPage } from '@/components/error-page';
import { apiGet } from '@/lib/server-api';
import { getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Suche' };

/** Ziel eines Treffers und der vollständigen Liste mit demselben Suchbegriff. */
const ROUTES: Record<SearchType, { path: string; list: (q: string) => string }> = {
  contact: { path: 'kontakte', list: (q) => `kontakte?q=${q}` },
  project: { path: 'projekte', list: (q) => `projekte?q=${q}` },
  task: { path: 'aufgaben', list: (q) => `aufgaben?ansicht=alle&q=${q}` },
  asset: { path: 'anlagen', list: (q) => `anlagen?q=${q}` },
  maintenance: { path: 'instandhaltung', list: (q) => `instandhaltung?ansicht=alle&q=${q}` },
};

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { slug } = await params;
  const q = ((await searchParams).q ?? '').trim();
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  const base = `/t/${slug}`;
  const result = q.length >= 2 ? await apiGet<SearchResult>(`/t/${slug}/search?q=${encodeURIComponent(q)}`) : null;
  const total = result?.ok ? result.data.groups.reduce((sum, g) => sum + g.total, 0) : 0;

  return (
    <>
      <PageHeader title="Suche" description="Sucht in allen Bereichen, die Sie sehen dürfen." />
      <form role="search" aria-label="Alles durchsuchen" className="mb-6 flex max-w-2xl gap-3" action={`${base}/suche`}>
        <div className="relative flex-1">
          <label htmlFor="suche-q" className="sr-only">
            Suchbegriff
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            id="suche-q"
            name="q"
            type="search"
            defaultValue={q}
            minLength={2}
            maxLength={100}
            placeholder="Name, Nummer, Titel oder Ort"
            className="pl-9"
          />
        </div>
        <button type="submit" className={buttonClass('primary')}>
          Suchen
        </button>
      </form>

      {q.length > 0 && q.length < 2 && <Alert tone="info">Bitte mindestens 2 Zeichen eingeben.</Alert>}
      {result && !result.ok && <Alert tone="danger">{result.error.message}</Alert>}
      {result?.ok && (
        <>
          <p role="status" className="mb-4 text-sm text-muted">
            {total === 0 ? `Keine Treffer für «${q}».` : total === 1 ? `1 Treffer für «${q}».` : `${total} Treffer für «${q}».`}
          </p>
          {total === 0 ? (
            <Card>
              <EmptyState
                icon={<Search className="size-8" />}
                title="Nichts gefunden"
                description="Anderen Begriff, eine Nummer oder einen Teil des Namens versuchen."
              />
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {result.data.groups
                .filter((g) => g.total > 0)
                .map((group) => {
                  const route = ROUTES[group.type];
                  return (
                    <Card key={group.type} title={`${SEARCH_TYPE_LABELS[group.type]} (${group.total})`}>
                      <ul className="divide-y divide-border">
                        {group.items.map((hit) => (
                          <li key={hit.id} className="py-2 first:pt-0 last:pb-0">
                            <Link
                              href={`${base}/${route.path}/${hit.id}`}
                              className="block rounded-sm text-sm text-ink underline-offset-2 hover:underline"
                            >
                              {hit.number && <span className="font-mono text-xs text-muted">{hit.number}</span>}
                              {hit.number && ' '}
                              {hit.title}
                            </Link>
                            {hit.detail && <p className="text-xs text-muted">{hit.detail}</p>}
                          </li>
                        ))}
                      </ul>
                      {group.total > SEARCH_LIMIT && (
                        <Link
                          href={`${base}/${route.list(encodeURIComponent(q))}`}
                          className="mt-3 inline-block text-sm font-medium text-primary underline-offset-2 hover:underline"
                        >
                          Alle {group.total} {SEARCH_TYPE_LABELS[group.type]} anzeigen
                        </Link>
                      )}
                    </Card>
                  );
                })}
            </div>
          )}
        </>
      )}
    </>
  );
}
