import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Projekt erfassen, Zeit buchen und einreichen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Projekte' }).click();
  await expect(page.getByRole('link', { name: 'Ersatz Trafostation Musterdorf (Demo)' })).toBeVisible();
  await expect(page.getByText('Tragwerk Wohnüberbauung Seeblick (Demo)')).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, '12-projekte');

  await page.getByRole('link', { name: 'Neues Projekt' }).click();
  await page.getByRole('textbox', { name: 'Projektnummer', exact: true }).fill('P-2026-777');
  await page.getByRole('textbox', { name: 'Projektname', exact: true }).fill('Netzanschluss Solarpark Beispiel');
  await page.getByLabel('Status').selectOption('active');
  await page.getByLabel('Kunde').selectOption({ label: 'Demo Netzbau AG' });
  await page.getByLabel('Start').fill('2026-03-01');
  await page.getByLabel('Ende').fill('2026-02-01');
  await page.getByRole('button', { name: 'Projekt erfassen' }).click();
  await expect(page.getByText('Ende liegt vor dem Start')).toBeVisible();
  await page.getByLabel('Ende').fill('2026-12-31');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Projekt erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Netzanschluss Solarpark Beispiel' })).toBeVisible();
  await shot(page, '13-projekt-detail');

  await page.getByRole('link', { name: 'Zeit erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Zeiterfassung' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Projekt', exact: true })).toHaveValue(/.+/);
  await page.getByRole('textbox', { name: 'Dauer', exact: true }).fill('abc');
  await page.getByRole('textbox', { name: 'Tätigkeit', exact: true }).fill('Netzanschlussgesuch');
  await page.getByRole('button', { name: 'Zeit erfassen' }).click();
  await expect(page.getByText('Dauer z. B. als 1:30, 1,5 oder 90m angeben')).toBeVisible();
  await page.getByRole('textbox', { name: 'Dauer', exact: true }).fill('1,5');
  await page.getByRole('button', { name: 'Zeit erfassen' }).click();
  await expect(page.getByRole('status').getByText('1:30 Stunden erfasst.')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Netzanschlussgesuch' });
  await expect(row.getByText('Entwurf')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '14-zeiterfassung');

  await row.getByRole('button', { name: /^Einreichen/ }).click();
  await expect(row.getByText('Eingereicht')).toBeVisible();
  await expect(row.getByRole('button', { name: /^Einreichen/ })).toHaveCount(0);
});

test('Freigabe durch eine andere Person', async ({ page }) => {
  await loginAs(page, 'Anna Keller');
  await page.getByRole('link', { name: /Offene Freigaben/ }).click();
  await expect(page.getByRole('link', { name: /Freigaben \(\d+\)/ })).toHaveAttribute('aria-current', 'page');
  const row = page.getByRole('row').filter({ hasText: 'Netzanschlussgesuch' });
  await expect(row.getByText('Marco Brunner (Demo)')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '15-freigaben');

  await row.getByRole('button', { name: /^Zurückweisen/ }).click();
  await row.getByLabel('Grund').fill('Bitte Gesuchsnummer ergänzen');
  await row.getByRole('button', { name: 'Zurückweisen', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Netzanschlussgesuch' })).toHaveCount(0);

  const other = page.getByRole('row').filter({ hasText: 'Montage Schaltanlage' });
  await other.getByRole('button', { name: /^Freigeben/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Montage Schaltanlage' })).toHaveCount(0);
});

test('Zurückgewiesene Zeit korrigieren und Lesezugriff ohne Zeiterfassung', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Zeiterfassung' }).click();
  const row = page.getByRole('row').filter({ hasText: 'Netzanschlussgesuch' });
  await expect(row.getByText('Grund: Bitte Gesuchsnummer ergänzen')).toBeVisible();
  await row.getByRole('link', { name: /^Bearbeiten/ }).click();
  await expect(page.getByRole('heading', { name: 'Zeiteintrag bearbeiten' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Tätigkeit', exact: true }).fill('Netzanschlussgesuch Nr. 2026-15');
  await page.getByRole('button', { name: 'Änderung speichern' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Nr. 2026-15' }).getByText('Entwurf')).toBeVisible();

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await loginAs(page, 'Lea Graf');
  await expect(page.getByRole('link', { name: 'Projekte' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zeiterfassung' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Projekte' }).click();
  await expect(page.getByRole('link', { name: 'Neues Projekt' })).toHaveCount(0);
  await page.goto('/t/demo-energie/zeiterfassung');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
});
