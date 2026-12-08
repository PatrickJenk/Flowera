import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Zeit auf einen Instandhaltungsauftrag buchen und am Auftrag sehen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await page.getByRole('link', { name: 'Störung Schutzrelais (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Störung Schutzrelais (Demo)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Arbeitszeit' })).toBeVisible();
  await expect(page.getByText('0 Zeiteinträge')).toBeVisible();

  await page.getByRole('link', { name: 'Zeit buchen' }).click();
  await expect(page.getByRole('heading', { name: 'Zeiterfassung', level: 1 })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Instandhaltungsauftrag' })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Auftrag', exact: true })).toHaveValue(/.+/);
  await expect(page.getByRole('combobox', { name: 'Auftrag', exact: true }).locator('option:checked')).toHaveText(
    /Störung Schutzrelais \(Demo\)/,
  );
  await expectAccessible(page);
  await page.getByRole('textbox', { name: 'Dauer', exact: true }).fill('2:15');
  await page.getByRole('textbox', { name: 'Tätigkeit', exact: true }).fill('Schutzrelais getauscht');
  await page.getByRole('button', { name: 'Zeit erfassen' }).click();
  await expect(page.getByText('2:15 Stunden erfasst.')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Schutzrelais getauscht' });
  await expect(row.getByText(/IH-\d{6} · Störung Schutzrelais \(Demo\)/)).toBeVisible();
  await shot(page, '25-zeit-auf-auftrag');

  // Umschalten auf Projekt zeigt die Projektauswahl.
  await page.getByRole('radio', { name: 'Projekt' }).check();
  await expect(page.getByRole('combobox', { name: 'Projekt', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Auftrag', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await page.getByRole('link', { name: 'Störung Schutzrelais (Demo)' }).click();
  await expect(page.getByText('1 Zeiteintrag')).toBeVisible();
  await expect(page.getByText('2:15 h')).toBeVisible();
});

test('Lesezugriff sieht die Arbeitszeit, aber bucht nicht', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await page.getByRole('link', { name: 'Störung Schutzrelais (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Arbeitszeit' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zeit buchen' })).toHaveCount(0);
  await expectAccessible(page);
});
