import { ASSET_IMPORT_COLUMNS, ASSET_STATUS_LABELS, ASSET_TYPE_LABELS } from '@flowera/contracts';
import { Card, PageHeader, buttonClass } from '@flowera/ui';
import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AssetImportForm } from '@/components/asset-import-form';
import { ErrorPage } from '@/components/error-page';
import { can, deniedMessage, getTenantContext } from '@/lib/tenant';

export const metadata: Metadata = { title: 'Anlagen importieren' };

export default async function AssetImportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getTenantContext(slug);
  if (!ctx.ok) return <ErrorPage status={ctx.status} />;
  if (!can(ctx.data, 'assets.write')) return <ErrorPage status={403} message={deniedMessage(ctx.data, 'assets.write')} />;
  return (
    <>
      <nav aria-label="Pfad" className="mb-2 text-sm text-muted">
        <Link href={`/t/${slug}/anlagen`} className="hover:underline">
          Anlagen
        </Link>{' '}
        / Import
      </nav>
      <PageHeader
        title="Anlagen importieren"
        description="Viele Anlagen auf einmal aus einer CSV-Datei anlegen, zum Beispiel aus Excel. Die Datei wird zuerst geprüft; gespeichert wird nur, wenn alle Zeilen gültig sind."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Datei" className="lg:col-span-2">
          <AssetImportForm slug={slug} />
        </Card>
        <Card title="Aufbau der Datei">
          <a href="/vorlagen/anlagen-import.csv" download className={buttonClass('secondary', 'sm')}>
            <Download className="size-4" aria-hidden />
            Vorlage herunterladen
          </a>
          <ul className="mt-4 space-y-1.5 text-sm text-muted">
            <li>
              Pflichtspalten:{' '}
              {ASSET_IMPORT_COLUMNS.filter((c) => c.required)
                .map((c) => c.header)
                .join(', ')}
              . Weitere Spalten sind freiwillig.
            </li>
            <li>«Übergeordnete Nummer» verweist auf eine bestehende Anlage oder eine Zeile derselben Datei.</li>
            <li>Typ: {Object.values(ASSET_TYPE_LABELS).join(', ')}.</li>
            <li>Status: {Object.values(ASSET_STATUS_LABELS).join(', ')}; leer = In Betrieb.</li>
            <li>Datum als TT.MM.JJJJ, Koordinaten in Grad (WGS84), z. B. 46,9480.</li>
            <li>Bestehende Anlagen werden nicht geändert; eine vergebene Nummer gilt als Fehler.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
