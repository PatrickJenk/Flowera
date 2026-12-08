import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

const HEADER = 'Nummer;Name;Typ;Status;Übergeordnete Nummer;Ort;Inbetriebnahme';
const file = (...lines: string[]) => ({
  name: 'anlagen.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from([HEADER, ...lines].join('\r\n'), 'utf8'),
});

test('Anlagen aus CSV prüfen, korrigieren und importieren', async ({ page }) => {
  await loginAs(page, 'Anna Keller');
  await page.getByRole('link', { name: 'Anlagen', exact: true }).click();
  await page.getByRole('link', { name: 'Importieren' }).click();
  await expect(page.getByRole('heading', { name: 'Anlagen importieren' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vorlage herunterladen' })).toHaveAttribute('href', '/vorlagen/anlagen-import.csv');
  await expectAccessible(page);

  // Fehlerhafte Datei: nichts wird gespeichert, Fehler stehen bei der Zeile.
  await page
    .getByLabel('CSV-Datei')
    .setInputFiles(file('E2E-TS;Trafostation E2E;Trafostation;;UW-01;Musterdorf;01.03.2021', 'E2E-T1;Trafo E2E;Rakete;;E2E-TS;;'));
  await page.getByRole('button', { name: 'Datei prüfen' }).click();
  await expect(page.getByText('1 von 2 Zeilen haben Fehler.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'E2E-T1' }).getByText('Typ «Rakete» ist unbekannt')).toBeVisible();
  await expect(page.getByRole('button', { name: /importieren/ })).toHaveCount(0);
  await expectAccessible(page);

  // Korrigierte Datei: Prüfung, dann Import.
  await page
    .getByLabel('CSV-Datei')
    .setInputFiles(file('E2E-TS;Trafostation E2E;Trafostation;;UW-01;Musterdorf;01.03.2021', 'E2E-T1;Trafo E2E;Transformator;;E2E-TS;;'));
  await page.getByRole('button', { name: 'Datei prüfen' }).click();
  await expect(page.getByText('Alle 2 Zeilen sind gültig. Es wurde noch nichts gespeichert.')).toBeVisible();
  await shot(page, '26-anlagen-import');
  await page.getByRole('button', { name: '2 Anlagen importieren' }).click();
  await expect(page.getByText('2 Anlagen wurden angelegt.')).toBeVisible();

  await page.getByRole('link', { name: 'Zu den Anlagen' }).click();
  await page.getByRole('link', { name: 'Trafo E2E' }).click();
  await expect(page.getByRole('heading', { name: 'Trafo E2E' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pfad' }).getByRole('link', { name: 'E2E-TS' })).toBeVisible();
});

test('Lesende sehen keinen Import', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Anlagen', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Importieren' })).toHaveCount(0);
});
