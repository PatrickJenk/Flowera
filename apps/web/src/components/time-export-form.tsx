import { Card, Input, Select, buttonClass } from '@flowera/ui';
import { Download } from 'lucide-react';

/**
 * CSV-Export der Zeiterfassung. Normales GET-Formular auf die API (gleiche Herkunft über den
 * Proxy, Session-Cookie); die Antwort ist ein Download, die Seite bleibt stehen.
 */
export function TimeExportForm({ slug, from, to, canExportAll }: { slug: string; from: string; to: string; canExportAll: boolean }) {
  return (
    <Card title="Export für Excel" className="mt-6">
      <form
        method="get"
        action={`/api/v1/t/${slug}/time-entries/export`}
        className="flex flex-wrap items-end gap-3"
        aria-label="Zeiten exportieren"
      >
        <div>
          <label htmlFor="export-from" className="mb-1.5 block text-sm font-medium">
            Von
          </label>
          <Input id="export-from" name="from" type="date" defaultValue={from} required />
        </div>
        <div>
          <label htmlFor="export-to" className="mb-1.5 block text-sm font-medium">
            Bis
          </label>
          <Input id="export-to" name="to" type="date" defaultValue={to} required />
        </div>
        {canExportAll && (
          <div>
            <label htmlFor="export-scope" className="mb-1.5 block text-sm font-medium">
              Personen
            </label>
            <Select id="export-scope" name="scope" defaultValue="mine">
              <option value="mine">Nur meine Zeiten</option>
              <option value="all">Alle Personen</option>
            </Select>
          </div>
        )}
        <button type="submit" className={buttonClass('secondary')}>
          <Download className="size-4" aria-hidden />
          CSV herunterladen
        </button>
        <p className="w-full text-xs text-muted">Höchstens 366 Tage. Der Export wird im Audit Log festgehalten.</p>
      </form>
    </Card>
  );
}
