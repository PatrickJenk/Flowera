import AxeBuilder from '@axe-core/playwright';
import { type Page, expect } from '@playwright/test';

export const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;

/** Anmeldung über den lokalen Testmodus (nur in Entwicklung verfügbar). */
export async function loginAs(page: Page, displayName: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Prüft WCAG 2.1 AA Regeln (inkl. Kontrast) auf der aktuellen Seite. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const violations = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
  expect(violations).toEqual([]);
}

export async function shot(page: Page, name: string) {
  if (SCREENSHOT_DIR) await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png`, fullPage: true });
}
