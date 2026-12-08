import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Eigene Aufgaben erledigen und neue Aufgabe mit Projekt erfassen', async ({ page }) => {
  await loginAs(page, 'Marco Brunner');
  await page.getByRole('link', { name: /Meine Aufgaben/ }).click();
  await expect(page.getByRole('heading', { name: 'Aufgaben' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Ansicht' })).toHaveValue('meine');
  const overdueRow = page.getByRole('row').filter({ hasText: 'Baugesuch Kabelersatz prüfen (Demo)' });
  await expect(overdueRow.getByText('Überfällig')).toBeVisible();
  // Aufgaben anderer Personen sind in «Meine» ausgeblendet.
  await expect(page.getByText('Schlüsselliste Trafostationen aktualisieren (Demo)')).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, '21-aufgaben');

  await page.getByRole('button', { name: 'Offerte Trafoservice einholen (Demo): Erledigt' }).click();
  await expect(page.getByText('Offerte Trafoservice einholen (Demo)')).toHaveCount(0);

  await page.getByRole('link', { name: 'Neue Aufgabe' }).click();
  await expect(page.getByRole('heading', { name: 'Neue Aufgabe' })).toBeVisible();
  // Vorbelegt: die angemeldete Person ist zuständig.
  await expect(page.getByRole('combobox', { name: 'Zuständig' })).toHaveValue(/.+/);
  await page.getByRole('button', { name: 'Aufgabe erfassen' }).click();
  await expect(page.getByText('Titel ist erforderlich')).toBeVisible();
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill('Kabelplan an Netzbau senden');
  await page.getByRole('combobox', { name: 'Projekt' }).selectOption({ label: 'P-2026-002 · Kabelersatz Beispielweg (Demo)' });
  await page.getByRole('combobox', { name: 'Priorität' }).selectOption('high');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Aufgabe erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Kabelplan an Netzbau senden' })).toBeVisible();

  await page.getByRole('button', { name: 'In Arbeit' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf offen' })).toBeVisible();
  await page.getByRole('button', { name: 'Erledigt' }).click();
  await expect(page.getByRole('button', { name: 'Wieder öffnen' })).toBeVisible();
  await expect(page.getByText(/^Erledigt \d/)).toBeVisible();
  await expectAccessible(page);
  await shot(page, '22-aufgabe-erledigt');

  // Projektseite zeigt die offenen Aufgaben des Projekts.
  await page.getByRole('link', { name: /Kabelersatz Beispielweg/ }).click();
  await expect(page.getByRole('heading', { name: 'Kabelersatz Beispielweg (Demo)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Baugesuch Kabelersatz prüfen (Demo)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Kabelplan an Netzbau senden' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Aufgabe erfassen' })).toBeVisible();
});

test('Lesende sehen Aufgaben ohne Aktionen', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Aufgaben', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aufgaben' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Neue Aufgabe' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Erledigt/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Sicherheitsschulung planen (Demo)' }).click();
  await expect(page.getByRole('heading', { name: 'Sicherheitsschulung planen (Demo)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expectAccessible(page);
});
