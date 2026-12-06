import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Auftrag aus der Anlage erfassen, durchführen und abschliessen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await expect(page.getByText('Überfällige Aufträge')).toBeVisible();
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Instandhaltung' })).toBeVisible();
  const overdueRow = page.getByRole('row').filter({ hasText: 'Jahresinspektion Trafostation (Demo)' });
  await expect(overdueRow.getByText('Überfällig')).toBeVisible();
  // Erledigte Aufträge sind in der Standardansicht ausgeblendet.
  await expect(page.getByText('Reinigung PV-Module (Demo)')).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, '19-instandhaltung');

  await page.getByRole('link', { name: 'Anlagen' }).click();
  await page.getByRole('link', { name: 'Trafostation Schulhaus (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Trafostation Schulhaus (Demo)' })).toBeVisible();
  await page.getByRole('link', { name: 'Auftrag erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Neuer Auftrag' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Anlage', exact: true })).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Auftrag erfassen' }).click();
  await expect(page.getByText('Titel ist erforderlich')).toBeVisible();
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill('Sichtkontrolle Zugang');
  await page.getByRole('combobox', { name: 'Priorität' }).selectOption('high');
  await page.getByRole('combobox', { name: 'Zuständig' }).selectOption({ label: 'Marco Brunner (Demo)' });
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Auftrag erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Sichtkontrolle Zugang' })).toBeVisible();
  await expect(page.getByText('IH-000005').first()).toBeVisible();

  await page.getByRole('button', { name: 'Arbeit beginnen' }).click();
  await expect(page.getByRole('button', { name: 'Abschliessen' })).toBeVisible();
  await page.getByRole('button', { name: 'Abschliessen' }).click();
  await page.getByRole('button', { name: 'Auftrag abschliessen' }).click();
  await expect(page.getByText('Bitte Ergebnis oder Begründung angeben')).toBeVisible();
  await page.getByRole('textbox', { name: 'Ergebnis' }).fill('Zugang frei, Schloss geölt.');
  await page.getByRole('button', { name: 'Auftrag abschliessen' }).click();
  await expect(page.getByText('Dieser Auftrag ist erledigt und kann nicht mehr geändert werden.')).toBeVisible();
  await expect(page.getByText('Zugang frei, Schloss geölt.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, '20-auftrag-abgeschlossen');
});

test('Lesende sehen Aufträge ohne Aktionen', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Neuer Auftrag' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Störung Schutzrelais (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Störung Schutzrelais (Demo)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abschliessen' })).toHaveCount(0);
  await expect(page.getByText('Dringend').first()).toBeVisible();
  await expectAccessible(page);
});

test('CSV-Export der Aufträge und der eigenen Zeiten', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  const orders = page.waitForEvent('download');
  await page.getByRole('link', { name: /CSV/ }).click();
  const ordersFile = await orders;
  expect(ordersFile.suggestedFilename()).toMatch(/^instandhaltung_\d{4}-\d{2}-\d{2}\.csv$/);

  await page.getByRole('link', { name: 'Zeiterfassung', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Export für Excel' })).toBeVisible();
  const times = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV herunterladen' }).click();
  const timesFile = await times;
  expect(timesFile.suggestedFilename()).toMatch(/^zeiterfassung_.*\.csv$/);
  await expectAccessible(page);
});
