import { expect, test } from '@playwright/test';
import { openScreen } from '../layout/audit';
import { activeName, controls, fromStart } from './support';

// US-092-AC1 on the Script screen: Tab is the element key inside the editor (US-020), so Esc then Tab
// is the documented way forward out of it. Real key presses on the production build with fake drivers.

const inEditor = (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.activeElement?.closest('.script-editor') !== null && document.activeElement !== null);

const lineTypes = (page: import('@playwright/test').Page) =>
  page.locator('.script-editor > p').evaluateAll((ps) => ps.map((p) => p.className));

test('US-092-AC1: on Script, Esc then Tab moves focus out of the editor, and forward Tab alone then reaches every control', async ({ page }) => {
  await openScreen(page, 'Script');
  const all = await controls(page);
  await fromStart(page);
  const reached: string[] = [];
  let leftEditor = false;
  for (let n = 0; n < 300; n++) {
    if (await inEditor(page)) {
      const types = await lineTypes(page);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      expect(await inEditor(page)).toBe(false);
      // Leaving changed nothing in the script.
      expect(await lineTypes(page)).toEqual(types);
      leftEditor = true;
    } else {
      await page.keyboard.press('Tab');
    }
    const now = await activeName(page);
    if (now !== null && reached.includes(now)) break;
    if (now !== null) reached.push(now);
  }
  expect(leftEditor).toBe(true);
  expect(all.filter((c) => !reached.includes(c))).toEqual([]);
});

test('US-092-AC1: a newly shown Script view holds the open script before any key or click, so the first click puts the caret in the editor', async ({ page }) => {
  await openScreen(page, 'Script');
  // No pointer or key event yet: the open script is already on the page.
  expect((await lineTypes(page)).length).toBeGreaterThan(1);
  await page.locator('.script-editor > p').last().click();
  expect(await inEditor(page)).toBe(true);
  expect(await page.evaluate(() => getSelection()?.anchorNode?.parentElement?.closest('.script-editor > p') === document.querySelector('.script-editor > p:last-of-type'))).toBe(true);
});

test('US-092-AC1: Tab in the editor still changes the element; only Esc then Tab leaves, and the shortcut list names that key', async ({ page }) => {
  await openScreen(page, 'Script');
  const editor = page.locator('.script-editor');
  await editor.locator('p').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  const before = await lineTypes(page);
  await page.keyboard.press('Tab');
  expect(await inEditor(page)).toBe(true);
  expect(await lineTypes(page)).not.toEqual(before);
  // Esc followed by another key does not arm a later Tab.
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  const typed = await lineTypes(page);
  await page.keyboard.press('Tab');
  expect(await inEditor(page)).toBe(true);
  expect(await lineTypes(page)).not.toEqual(typed);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  expect(await inEditor(page)).toBe(false);

  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await page.locator('.menu-item', { hasText: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('region', { name: 'Keyboard shortcuts' })).toContainText('Leave the script editor');
});
