'use client';
import { ASSET_IMPORT_MAX_ROWS, type AssetImportResult } from '@flowera/contracts';
import { Alert, Badge, Button, Table, Td, Th } from '@flowera/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, useId, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

/** Excel speichert CSV je nach Einstellung als UTF-8 oder Windows-1252 («ANSI»). */
async function readCsv(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Datei wählen, prüfen, Ergebnis pro Zeile anzeigen und erst danach importieren (ADR 0016). */
export function AssetImportForm({ slug }: { slug: string }) {
  const router = useRouter();
  const inputId = useId();
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [result, setResult] = useState<AssetImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'check' | 'import' | null>(null);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    setResult(null);
    setError(null);
    setFile(chosen ? { name: chosen.name, csv: await readCsv(chosen) } : null);
  }

  async function send(dryRun: boolean) {
    if (!file) return;
    setBusy(dryRun ? 'check' : 'import');
    setError(null);
    try {
      const response = await apiSend<AssetImportResult>('POST', `/t/${slug}/assets/import`, { csv: file.csv, dryRun });
      setResult(response);
      if (!dryRun && response.created > 0) router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? (Object.values(err.fields)[0] ?? err.message) : 'Die Datei konnte nicht geprüft werden.');
    } finally {
      setBusy(null);
    }
  }

  const failed = result?.rows.filter((r) => r.errors.length > 0).length ?? 0;
  const imported = result && result.created > 0;

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
          CSV-Datei
        </label>
        <input
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          onChange={onFile}
          aria-describedby={`${inputId}-hint`}
          className="block w-full text-sm text-ink file:mr-3 file:rounded-md file:border file:border-border-strong file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium"
        />
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-muted">
          Semikolon oder Komma getrennt, höchstens {ASSET_IMPORT_MAX_ROWS} Anlagen.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          onClick={() => send(true)}
          disabled={!file || Boolean(imported)}
          loading={busy === 'check'}
        >
          Datei prüfen
        </Button>
        {result?.valid && !imported && (
          <Button type="button" onClick={() => send(false)} loading={busy === 'import'}>
            {result.rows.length === 1 ? '1 Anlage importieren' : `${result.rows.length} Anlagen importieren`}
          </Button>
        )}
      </div>

      <div role="status" aria-live="polite" className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        {result && result.fileErrors.length > 0 && (
          <Alert tone="danger" title="Die Datei kann nicht gelesen werden">
            <ul className="list-disc pl-5">
              {result.fileErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
        {result && result.fileErrors.length === 0 && !imported && (
          <Alert tone={result.valid ? 'success' : 'danger'}>
            {result.valid
              ? `Alle ${result.rows.length} Zeilen sind gültig. Es wurde noch nichts gespeichert.`
              : `${failed} von ${result.rows.length} Zeilen haben Fehler. Bitte die Datei korrigieren und erneut prüfen; es wird nichts gespeichert.`}
          </Alert>
        )}
        {imported && (
          <Alert tone="success" title="Import abgeschlossen">
            {result.created === 1 ? '1 Anlage wurde angelegt.' : `${result.created} Anlagen wurden angelegt.`}{' '}
            <Link href={`/t/${slug}/anlagen`} className="font-medium underline">
              Zu den Anlagen
            </Link>
          </Alert>
        )}
      </div>

      {result && result.rows.length > 0 && !imported && (
        <Table caption={`Prüfergebnis für ${file?.name ?? 'die Datei'}`}>
          <thead>
            <tr>
              <Th>Zeile</Th>
              <Th>Nummer</Th>
              <Th>Name</Th>
              <Th className="hidden md:table-cell">Übergeordnet</Th>
              <Th>Ergebnis</Th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <tr key={row.line}>
                <Td className="font-mono text-xs text-muted tabular-nums">{row.line}</Td>
                <Td className="font-mono text-xs">{row.number || '–'}</Td>
                <Td>{row.name || '–'}</Td>
                <Td className="hidden font-mono text-xs text-muted md:table-cell">{row.parent ?? '–'}</Td>
                <Td>
                  {row.errors.length === 0 ? (
                    <Badge tone="success">OK</Badge>
                  ) : (
                    <ul className="space-y-0.5 text-sm text-danger">
                      {row.errors.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
