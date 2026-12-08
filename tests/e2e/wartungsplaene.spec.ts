import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Wartungsplan erfassen, fällige Aufträge erzeugen und Plan pausieren', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await page.getByRole('link', { name: 'Wartungspläne' }).click();
  await expect(page.getByRole('heading', { name: 'Wartungspläne' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Thermografie Schaltanlage (Demo)' }).getByText('Pausiert')).toBeVisible();
  await expectAccessible(page);

  // Demo: zwei Pläne sind innerhalb des Vorlaufs fällig.
  await page.getByRole('button', { name: 'Fällige Pläne jetzt prüfen' }).click();
  await expect(page.getByText(/Aufträge erzeugt\./)).toBeVisible();
  const oil = page.getByRole('row').filter({ hasText: 'Ölprobe Transformator T1 (Demo)' });
  await expect(oil.getByText('Offen')).toBeVisible();
  await shot(page, '23-wartungsplaene');

  await page.getByRole('link', { name: 'Neuer Wartungsplan' }).click();
  await expect(page.getByRole('heading', { name: 'Neuer Wartungsplan' })).toBeVisible();
  await page.getByRole('button', { name: 'Plan erfassen' }).click();
  await expect(page.getByText('Titel ist erforderlich')).toBeVisible();
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill('Batterieprüfung USV');
  await page.getByRole('combobox', { name: 'Anlage', exact: true }).selectOption({ label: 'UW-01 · Unterwerk Musterdorf (Demo)' });
  await page.getByRole('spinbutton', { name: 'Alle' }).fill('3');
  await page.getByRole('combobox', { name: 'Einheit' }).selectOption('month');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Plan erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Batterieprüfung USV' })).toBeVisible();
  await expect(page.getByText('Wartungsplan · alle 3 Monate')).toBeVisible();

  await page.getByRole('button', { name: 'Auftrag jetzt erzeugen' }).click();
  await expect(page.getByText(/Auftrag IH-\d+ erzeugt\./)).toBeVisible();
  await expect(page.getByText('Sobald der offene Auftrag erledigt ist')).toBeVisible();
  await page
    .getByRole('link', { name: /fällig/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Batterieprüfung USV' })).toBeVisible();
  await expect(page.getByText('Dieser Auftrag wurde aus dem Plan erzeugt.')).toBeVisible();
  await page.getByRole('link', { name: 'Batterieprüfung USV' }).last().click();

  await page.getByLabel('Plan aktiv').uncheck();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Änderungen gespeichert.')).toBeVisible();
  await expect(page.getByText('Nicht, solange der Plan pausiert ist')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '24-wartungsplan');
});

test('Lesende sehen Pläne ohne Aktionen', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Instandhaltung', exact: true }).click();
  await page.getByRole('link', { name: 'Wartungspläne' }).click();
  await expect(page.getByRole('link', { name: 'Neuer Wartungsplan' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Fällige Pläne jetzt prüfen' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Sichtkontrolle PV-Anlage (Demo)' }).click();
  await expect(page.getByText('jeden Monat').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expectAccessible(page);
});
