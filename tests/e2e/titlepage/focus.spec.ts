import { expect, test, type Page } from '@playwright/test';
import { clickLine, cursor, hints, lines, load, open, type Line } from '../editor/support';

// Focus mode on the production build with the real stylesheets (fake drivers). Appearance itself is the
// owner's to judge; these check what is visible.

test('US-062-AC2: in focus mode the top bar, element bar, navigator, scratchpad, and status bar are not visible', async ({ page }) => {
  await open(page);
  await load(page, [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'Maya waits.']]);
  const chrome = {
    'top bar': page.locator('header.topbar'),
    'element bar': page.getByRole('toolbar', { name: 'Formatting' }),
    navigator: page.locator('#scene-navigator'),
    scratchpad: page.getByRole('region', { name: 'Scratchpad panel' }),
    'status bar': page.locator('.script-status'),
    'app status bar': page.locator('footer.statusbar'),
  };
  for (const [, l] of Object.entries(chrome).filter(([n]) => n !== 'app status bar')) await expect(l).toBeVisible();
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Focus bar' })).toBeVisible();
  for (const [name, l] of Object.entries(chrome)) await expect(l, name).toBeHidden();
  await expect(page.locator('.script-page')).toBeVisible();
  await expect(page.locator('.script-editor')).toBeInViewport();
});

const SPEECH: Line[] = [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'Maya waits.'], ['character', 'MAYA'], ['dialog', 'Where is he?']];

/** Enter, Tab, Shift+Tab, and an accepted suggestion, with real keys; what the editor holds after each. */
async function writeWithKeys(page: Page) {
  const seen: unknown[] = [];
  const note = async () => seen.push({ lines: await lines(page), at: await cursor(page), hints: await hints(page) });
  await clickLine(page, 3); // end of the Dialog line
  await page.keyboard.press('Enter'); // Dialog -> Character
  await note();
  await page.keyboard.type('m');
  await expect(page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option')).toHaveText(['MAYA']);
  await page.keyboard.press('Enter'); // accepts MAYA, moves to Dialog
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toHaveCount(0);
  await note();
  await page.keyboard.type('Here.');
  await page.keyboard.press('Enter'); // Dialog -> Character
  await page.keyboard.press('Tab'); // Character -> next in the Tab order
  await note();
  await page.keyboard.press('Shift+Tab'); // and back
  await note();
  return seen;
}

test('US-062-AC3: Enter, Tab, Shift+Tab, and autocomplete behave in focus mode as in the normal view (real keys)', async ({ page }) => {
  await open(page);
  await load(page, SPEECH);
  const normal = await writeWithKeys(page);

  await open(page);
  await load(page, SPEECH);
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Focus bar' })).toBeVisible();
  const focused = await writeWithKeys(page);
  expect(await page.evaluate(() => document.documentElement.dataset.focus)).toBe('on');
  expect(focused).toEqual(normal);
  expect(normal).toHaveLength(4);
});

test('US-063-AC2: in focus mode Esc closes an open autocomplete list first; a second Esc exits focus mode (real keys)', async ({ page }) => {
  await open(page);
  await load(page, SPEECH);
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  const bar = page.getByRole('region', { name: 'Focus bar' });
  await expect(bar).toBeVisible();
  await clickLine(page, 3);
  await page.keyboard.press('Enter'); // Dialog -> Character
  await page.keyboard.type('m');
  const list = page.getByRole('listbox', { name: 'Suggestions' });
  await expect(list).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.focus)).toBe('on');
  expect(await page.evaluate(() => window.__pageOne!.ctx.platform.window.isFullscreen())).toBe(true);
  expect((await lines(page))[(await cursor(page)).line]).toEqual(['character', 'M']);

  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.dataset.focus)).toBeUndefined();
  expect(await page.evaluate(() => window.__pageOne!.ctx.platform.window.isFullscreen())).toBe(false);
  await expect(page.locator('header.topbar')).toBeVisible();
});
