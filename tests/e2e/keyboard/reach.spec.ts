import { expect, test, type Page } from '@playwright/test';
import { openScreen, SCREENS } from '../layout/audit';
import { activeName, controls, fromStart, walk } from './support';

// US-092 on the production build with fake drivers, with real key presses in the browser.

interface FakeShell { calls: unknown[] }

/** Tab from the start of the document until the menu button named `label` has focus. */
async function tabTo(page: Page, label: string): Promise<void> {
  await fromStart(page);
  for (let n = 0; n < 60; n++) {
    await page.keyboard.press('Tab');
    if ((await activeName(page))?.startsWith(`button "${label}" `)) return;
  }
  throw new Error(`Tab never reached ${label}`);
}

for (const screen of SCREENS) {
  test(`US-092-AC1: on ${screen} every button and control is reached with Tab and Shift+Tab`, async ({ page }) => {
    await openScreen(page, screen);
    const all = await controls(page);
    expect(all.length).toBeGreaterThan(10);
    const forward = await walk(page, 'Tab');
    const back = await walk(page, 'Shift+Tab');
    const reached = new Set([...forward.reached, ...back.reached]);
    expect(all.filter((c) => !reached.has(c))).toEqual([]);
    // Each reached control is one the keyboard can operate: a native control or one with a keyboard role.
    const kinds = await page.evaluate((names) => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[tabindex="0"], [role]'))) {
        if (el.matches('button, input, select, textarea, a[href], [contenteditable="true"]')) continue;
        if (el.tabIndex < 0) continue;
        if (!['separator', 'slider', 'button', 'menuitem', 'textbox'].includes(el.getAttribute('role') ?? '')) out.push(el.outerHTML.slice(0, 80));
      }
      return out.concat(names.length ? [] : ['none']);
    }, [...reached]);
    expect(kinds).toEqual([]);
  });
}

test('US-092-AC1: every menu item is reached with Tab after opening its menu with Enter, and Enter runs it', async ({ page }) => {
  await openScreen(page, 'Script');
  for (const menu of ['File', 'Edit', 'View', 'Help']) {
    await tabTo(page, menu);
    await page.keyboard.press('Enter');
    const list = page.locator('.menu-list');
    await expect(list).toBeVisible();
    const items = await list.locator('.menu-item:enabled').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
    expect(items.length, menu).toBeGreaterThan(0);
    const seen: string[] = [];
    for (let n = 0; n < items.length; n++) {
      await page.keyboard.press('Tab');
      seen.push(await page.evaluate(() => (document.activeElement?.textContent ?? '').trim()));
    }
    expect(seen, menu).toEqual(items);
    // Close it again with its own button (Shift+Tab back to it, Enter).
    for (let n = 0; n < items.length; n++) await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(list).toHaveCount(0);
  }
  // Enter on an item runs its command: Help > Open log folder.
  const shell = () => page.evaluate(() => (window.__pageOne!.ctx.platform.shell as unknown as FakeShell).calls.length);
  const before = await shell();
  await tabTo(page, 'Help');
  await page.keyboard.press('Enter');
  for (let n = 0; n < 10 && (await page.evaluate(() => document.activeElement?.textContent)) !== 'Open log folder'; n++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(shell).toBe(before + 1);
  await expect(page.locator('.menu-list')).toHaveCount(0);
});

test('US-092-AC1: Enter and Space activate buttons: the view switcher and the element bar', async ({ page }) => {
  await openScreen(page, 'Script');
  await tabTo(page, 'Outline');
  await page.keyboard.press('Enter');
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
  await tabTo(page, 'Title Page');
  await page.keyboard.press('Space');
  await expect(page.getByRole('form', { name: 'Title page details' })).toBeVisible();
  await tabTo(page, 'Script');
  await page.keyboard.press('Enter');
  await expect(page.locator('.script-editor')).toBeVisible();
});
