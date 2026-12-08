import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Globale Suche aus der Navigation, Treffer öffnen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  const box = page.getByRole('searchbox', { name: 'Suche in allen Bereichen' });
  await box.fill('Trafostation');
  await box.press('Enter');
  await expect(page.getByRole('heading', { name: 'Suche', level: 1 })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /Treffer für «Trafostation»/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Anlagen \(\d+\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Instandhaltungsaufträge \(\d+\)$/ })).toBeVisible();
  await expectAccessible(page);
  await shot(page, '27-suche');

  await page.getByRole('link', { name: 'TS-102 Trafostation Schulhaus (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Trafostation Schulhaus (Demo)' })).toBeVisible();

  // Auftragsnummer und leere Suche
  await page.getByRole('searchbox', { name: 'Suche in allen Bereichen' }).fill('IH-000001');
  await page.getByRole('searchbox', { name: 'Suche in allen Bereichen' }).press('Enter');
  await expect(page.getByText('1 Treffer für «IH-000001».')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Suchbegriff' }).fill('xyz-gibt-es-nicht');
  await page.getByRole('button', { name: 'Suchen' }).click();
  await expect(page.getByText('Nichts gefunden')).toBeVisible();
  await expectAccessible(page);
});
