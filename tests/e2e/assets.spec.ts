import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Anlagenbaum, Unteranlage erfassen und umhängen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Anlagen' }).click();
  await expect(page.getByRole('heading', { name: 'Anlagen' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unterwerk Musterdorf (Demo)' })).toBeVisible();
  await expect(page.getByText('Ebene 3:').first()).toBeAttached();
  await expectAccessible(page);
  await shot(page, '17-anlagen');

  await page.getByRole('link', { name: 'Trafostation Schulhaus (Demo)' }).click();
  await expect(page.getByRole('navigation', { name: 'Pfad' }).getByRole('link', { name: 'UW-01' })).toBeVisible();
  await page.getByRole('link', { name: 'Unteranlage erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Neue Anlage' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Übergeordnete Anlage' })).toHaveValue(/.+/);
  await page.getByRole('textbox', { name: 'Anlagennummer', exact: true }).fill('TS-102.T1');
  await page.getByRole('textbox', { name: 'Bezeichnung', exact: true }).fill('Transformator T1 400 kVA');
  await page.getByRole('combobox', { name: 'Typ', exact: true }).selectOption('transformer');
  await page.getByRole('textbox', { name: 'Breite (WGS84)' }).fill('46,95');
  await page.getByRole('button', { name: 'Anlage erfassen' }).click();
  await expect(page.getByText('Breite und Länge gemeinsam angeben')).toBeVisible();
  await page.getByRole('textbox', { name: 'Länge (WGS84)' }).fill('7,44');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Anlage erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Transformator T1 400 kVA' })).toBeVisible();
  const path = page.getByRole('navigation', { name: 'Pfad' });
  await expect(path.getByRole('link', { name: 'TS-102' })).toBeVisible();
  await expect(page.getByText('46.9500, 7.4400')).toBeVisible();
  await shot(page, '18-anlage-detail');

  // Umhängen: Der eigene Teilbaum wird gar nicht angeboten (API und Datenbank prüfen zusätzlich).
  await path.getByRole('link', { name: 'UW-01' }).click();
  await expect(page.getByRole('heading', { name: 'Unterwerk Musterdorf (Demo)' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Übergeordnete Anlage' }).locator('option', { hasText: 'TS-101' })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Übergeordnete Anlage' }).selectOption({ label: 'PV-01 · PV-Anlage Werkhof (Demo)' });
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Änderungen gespeichert.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pfad' }).getByRole('link', { name: 'PV-01' })).toBeVisible();
});

test('Lesende sehen Anlagen ohne Bearbeitung', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Anlagen' }).click();
  await expect(page.getByRole('link', { name: 'Neue Anlage' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Trafostation Dorfplatz (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Trafostation Dorfplatz (Demo)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Unteranlage erfassen' })).toHaveCount(0);
  await expectAccessible(page);
});
