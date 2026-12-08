import { expect, test } from '@playwright/test';
import { expectAccessible, loginAs, shot } from './helpers';

test.describe.configure({ mode: 'serial' });

test('Login zeigt Testmodus und ist barrierefrei', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
  await expect(page.getByText('Lokaler Testmodus')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '01-login');
});

test('Nicht angemeldete Personen werden zur Anmeldung geleitet', async ({ page }) => {
  await page.goto('/t/demo-energie/kontakte');
  await expect(page).toHaveURL(/\/login$/);
});

test('Kundenportal: Dashboard, Kontakte erfassen und suchen', async ({ page }) => {
  await loginAs(page, 'Anna Keller');
  await expect(page).toHaveURL(/\/t\/demo-energie$/);
  await expect(page.getByRole('heading', { name: /Guten Tag, Anna/ })).toBeVisible();
  await expect(page.getByText('Demo Energie AG').first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, '02-dashboard');

  await page.getByRole('link', { name: 'Kontakte' }).click();
  await expect(page.getByRole('link', { name: 'Demo Netzbau AG' })).toBeVisible();
  await expect(page.getByText('Demo Bauherrschaft AG')).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, '03-kontakte');

  await page.getByRole('link', { name: 'Neuer Kontakt' }).click();
  await page.getByRole('button', { name: 'Kontakt erfassen' }).click();
  await expect(page.getByText('Name ist erforderlich')).toBeVisible();
  await page.getByLabel('Firmenname').fill('Elektro Beispiel AG');
  await page.getByLabel('Ort').fill('Solothurn');
  await page.getByLabel('E-Mail').fill('kaputt');
  await page.getByRole('button', { name: 'Kontakt erfassen' }).click();
  await expect(page.getByText('Ungültige E-Mail-Adresse')).toBeVisible();
  await page.getByLabel('E-Mail').fill('info@elektro-beispiel.example');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Kontakt erfassen' }).click();
  await expect(page.getByRole('heading', { name: 'Elektro Beispiel AG' })).toBeVisible();
  await shot(page, '04-kontakt-detail');

  await page.goto('/t/demo-energie/kontakte?q=Solothurn');
  await expect(page.getByRole('link', { name: 'Elektro Beispiel AG' })).toBeVisible();
});

test('Fremder Mandant ist auch über die URL gesperrt', async ({ page }) => {
  await loginAs(page, 'Anna Keller');
  await page.goto('/t/demo-ingenieure');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
});

test('Lesezugriff sieht keine Bearbeitungsfunktionen', async ({ page }) => {
  await loginAs(page, 'Lea Graf');
  await page.getByRole('link', { name: 'Kontakte' }).click();
  await expect(page.getByRole('link', { name: 'Demo Netzbau AG' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Neuer Kontakt' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByText('Verwaltung')).toHaveCount(0);
  await page.goto('/t/demo-energie/kontakte/neu');
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible();
});

test('Studio: Mandant erstellen, Modul sperren und wieder aktivieren', async ({ page, browser }) => {
  await loginAs(page, 'Studio Admin');
  await expect(page).toHaveURL(/\/studio$/);
  await expect(page.getByRole('link', { name: 'Demo Energie AG' })).toBeVisible();
  await expectAccessible(page);
  await shot(page, '05-studio');

  await page.getByRole('link', { name: 'Neuer Mandant' }).click();
  await page.getByLabel('Unternehmensname').fill('Gemeindewerke Test');
  await expect(page.getByLabel('Kurzname (URL)')).toHaveValue('gemeindewerke-test');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Tina Test');
  await page.getByLabel('E-Mail').fill('tina@gemeindewerke-test.example');
  await expectAccessible(page);
  await shot(page, '06-neuer-mandant');
  await page.getByRole('button', { name: 'Mandant erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'Gemeindewerke Test' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Mandant erstellt' })).toBeVisible();
  await expectAccessible(page);
  await shot(page, '07-mandant-detail');

  // Zeiterfassung für Demo Energie deaktivieren (Kontakte und Projekte haben abhängige Module)
  await page.goto('/studio');
  await page.getByRole('link', { name: 'Demo Energie AG' }).click();
  const timeRow = page.getByRole('listitem').filter({ hasText: 'Arbeitszeit mit Projektbezug' });
  await timeRow.getByRole('button', { name: 'Deaktivieren' }).click();
  await expect(page.getByText('Die Daten bleiben erhalten')).toBeVisible();
  await timeRow.getByRole('group').getByRole('button', { name: 'Deaktivieren' }).click();
  await expect(page.getByText('Zeiterfassung deaktiviert.')).toBeVisible();

  const customer = await browser.newPage();
  await loginAs(customer, 'Anna Keller');
  await expect(customer.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Zeiterfassung' })).toHaveCount(0);
  await customer.goto('/t/demo-energie/zeiterfassung');
  await expect(customer.getByText('Dieses Modul ist für Ihr Unternehmen nicht aktiviert')).toBeVisible();

  await timeRow.getByRole('button', { name: 'Aktivieren' }).click();
  await expect(page.getByText('Zeiterfassung aktiviert.')).toBeVisible();
  await customer.goto('/t/demo-energie/zeiterfassung');
  await expect(customer.getByRole('heading', { name: 'Zeiterfassung' })).toBeVisible();
  await customer.close();
});

test('Rollenverwaltung und Audit Log im Kundenportal', async ({ page }) => {
  await loginAs(page, 'Anna Keller');
  await page.getByRole('link', { name: 'Rollen' }).click();
  await expect(page.getByRole('heading', { name: 'Administration' })).toBeVisible();
  await page.getByRole('button', { name: 'Neue Rolle' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Disposition');
  await page.getByLabel('Kontakte anzeigen').check();
  await page.getByLabel('Kontakte erfassen und bearbeiten').check();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Disposition' })).toBeVisible();
  await shot(page, '08-rollen');

  await page.getByRole('link', { name: 'Benutzer' }).click();
  await page.getByLabel('Rolle von Nora Berger (Demo)').selectOption({ label: 'Disposition' });
  await expect(page.getByText('Nora Berger (Demo) wurde aktualisiert.')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '09-benutzer');

  await page.getByRole('link', { name: 'Audit Log' }).click();
  await expect(page.getByRole('cell', { name: 'Rolle erstellt' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Modul deaktiviert' }).first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, '10-audit');
});

test('Mobile Navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, 'Anna Keller');
  await page.getByRole('button', { name: 'Menü öffnen' }).click();
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Kontakte' }).click();
  await expect(page.getByRole('heading', { name: 'Kontakte' })).toBeVisible();
  await shot(page, '11-mobile');
});

test('Studio: Konfiguration mit Vorschau veröffentlichen und zurücksetzen', async ({ page }) => {
  await loginAs(page, 'Studio Admin');
  await page.getByRole('link', { name: 'Demo Ingenieure GmbH' }).click();
  const panel = page.getByRole('region', { name: 'Konfiguration', exact: true });
  await panel.getByRole('textbox', { name: 'Name', exact: true }).fill('Demo Ingenieure GmbH (Pilot)');
  await panel.getByLabel('Zeiterfassung').uncheck();
  await panel.getByLabel('Aufgaben').uncheck();
  await panel.getByLabel('Projekte').uncheck();
  await panel.getByRole('button', { name: 'Vorschau' }).click();
  await expect(panel.getByText('Name: «Demo Ingenieure GmbH» → «Demo Ingenieure GmbH (Pilot)»')).toBeVisible();
  await expect(panel.getByText('Zeiterfassung deaktivieren')).toBeVisible();
  await expectAccessible(page);
  await shot(page, '16-konfiguration-vorschau');
  await panel.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Ingenieure GmbH (Pilot)' })).toBeVisible();
  await expect(page.getByText('Aktuelle Version: 2')).toBeVisible();

  await page.getByRole('button', { name: 'Rücksetzen auf Version 1 prüfen' }).click();
  await expect(page.getByText('Projekte aktivieren')).toBeVisible();
  await page.getByRole('button', { name: 'Auf Version 1 zurücksetzen' }).click();
  await expect(page.getByRole('heading', { name: 'Demo Ingenieure GmbH', exact: true })).toBeVisible();
  await expect(page.getByText('Aktuelle Version: 3')).toBeVisible();
  await expect(page.getByText('Zurückgesetzt auf Version 1')).toBeVisible();
});
