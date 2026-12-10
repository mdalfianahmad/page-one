import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { cursor, lines, open } from '../editor/support';

// Autocomplete and find with real keystrokes on the production build (fake drivers).

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));

async function openLate(page: Page) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
}
/** Clicks into the first script line with exactly this text, like a writer, then moves to its end. */
async function clickText(page: Page, text: string) {
  await page.locator('.script-editor > p').filter({ hasText: new RegExp(`^${text.replace(/[.?*]/g, '\\$&')}$`) }).first().click();
  await page.keyboard.press('End');
}
const list = (page: Page) => page.getByRole('listbox', { name: 'Suggestions' });

test('US-025-AC1: typing M on a Character line offers MAYA; Enter accepts it and moves to Dialog (real keys)', async ({ page }) => {
  await openLate(page);
  await clickText(page, 'You said eleven.');
  await page.keyboard.press('Enter'); // Dialog → Character
  const count = (await lines(page)).length;
  await page.keyboard.type('m');
  await expect(list(page).getByRole('option')).toHaveText(['MAYA']);
  await page.keyboard.press('Enter');
  await expect(list(page)).toHaveCount(0);
  const after = await lines(page);
  const at = await cursor(page);
  expect(after.length).toBe(count + 1);
  expect(after[at.line - 1]).toEqual(['character', 'MAYA']);
  expect(after[at.line]).toEqual(['dialog', '']);
});

test('US-025-AC4: Esc closes the list and leaves the typed text (real keys)', async ({ page }) => {
  await openLate(page);
  await clickText(page, 'You said eleven.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('m');
  await expect(list(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list(page)).toHaveCount(0);
  const at = await cursor(page);
  expect((await lines(page))[at.line]).toEqual(['character', 'M']);
});

test('US-029-AC1: find highlights matches and moves with next and previous (real keys)', async ({ page }) => {
  await openLate(page);
  await clickText(page, 'INT. LAUNDROMAT - NIGHT');
  await page.keyboard.press('ControlOrMeta+f');
  const field = page.getByRole('textbox', { name: 'Find text' });
  await expect(field).toBeFocused();
  await field.fill('DRYER');
  const status = page.getByRole('search', { name: 'Find in script' }).getByRole('status');
  await expect(page.locator('.script-editor .find-match')).toHaveCount(2);
  await expect(status).toHaveText('1 of 2');
  await field.press('Enter');
  await expect(status).toHaveText('2 of 2');
  await field.press('Shift+Enter');
  await expect(status).toHaveText('1 of 2');
});
