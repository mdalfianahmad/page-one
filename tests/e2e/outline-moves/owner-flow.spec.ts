import { expect, test, type Page } from '@playwright/test';
import { open } from '../editor/support';

// The owner's flow in the installed app: a new script, Story Spine beats added in the Outline, scenes
// written, then scenes moved into beats with the Move menu and by dragging a card. Two rules of the
// desktop shells that the browser engines here do not have are reproduced in the page:
//  - macOS WebKit (WKWebView) never focuses a button on a mouse click; the click clears focus instead
//    (WebCore: form controls are not mouse-focusable on Cocoa). Playwright's WebKit (GTK) and Chromium do.
//  - Tauri's window drag-and-drop handler (on by default, used for dropping .fountain files) takes every
//    drag over the webview, so HTML drag events (dragenter, dragover, drop) never reach the page.
// Both are proxies for the shells, not the shells themselves.

async function macButtons(page: Page) {
  await page.addInitScript(() => {
    // Bubble phase on window: after the page's own handlers, so a page that prevents the default keeps focus.
    window.addEventListener('mousedown', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (e.defaultPrevented || !t?.closest('button')) return;
      e.preventDefault(); // the engine here would focus the button; macOS WebKit does not
      (document.activeElement as HTMLElement | null)?.blur?.();
    });
  });
}

async function shellTakesDrags(page: Page) {
  await page.addInitScript(() => {
    for (const type of ['dragenter', 'dragover', 'dragleave', 'drop'])
      window.addEventListener(type, (e) => e.stopImmediatePropagation(), true);
  });
}

const view = (page: Page, name: string) => page.getByRole('group', { name: 'View' }).getByRole('button', { name }).click();
const beat = (page: Page, n: number) => page.getByRole('region', { name: `Beat ${n}` });
const headingsIn = (page: Page, n: number) => beat(page, n).locator('.scene-card .card-heading').allTextContents();

/** New script with one scene, Story Spine beats from the Outline, and a second scene written from beat 2. */
async function ownerScript(page: Page) {
  await open(page);
  await page.keyboard.type('INT. KITCHEN - DAY');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ana cooks.');
  await view(page, 'Outline');
  await page.getByRole('group', { name: 'Add beats' }).getByRole('button', { name: 'Story Spine' }).click();
  await expect(page.locator('.outline-row[data-beat]:not([data-beat=""])')).toHaveCount(7);
  await beat(page, 2).getByRole('button', { name: 'Write this beat' }).click();
  await page.keyboard.type('EXT. STREET - NIGHT');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ana runs.');
  await view(page, 'Outline');
  await expect(page.getByRole('region', { name: 'Unassigned' }).locator('.card-heading')).toHaveText(['INT. KITCHEN - DAY']);
  await expect(beat(page, 2).locator('.card-heading')).toHaveText(['EXT. STREET - NIGHT']);
}

test('US-055-AC3: in a new script with Story Spine beats, Move to beat moves the scene when a click does not focus buttons (macOS WebKit)', async ({ page }) => {
  await macButtons(page);
  await ownerScript(page);
  await page.getByRole('button', { name: 'Move scene 1' }).click();
  await page.getByRole('menuitem', { name: /^Beat 4:/ }).click();
  await expect.poll(() => headingsIn(page, 4)).toEqual(['INT. KITCHEN - DAY']);
  await expect(page.getByRole('region', { name: 'Unassigned' })).toHaveCount(0);
  // And Move down from the menu, in the same conditions.
  await page.getByRole('button', { name: 'Move scene 2' }).click();
  await page.getByRole('menuitem', { name: 'Move down' }).click();
  await expect.poll(() => headingsIn(page, 5)).toEqual(['INT. KITCHEN - DAY']);
});

test('US-055-AC2: in a new script with Story Spine beats, dragging a card into a beat moves it when the shell takes HTML drag events (Tauri)', async ({ page }) => {
  await shellTakesDrags(page);
  await ownerScript(page);
  // Grab the card by its heading, as a writer does, and drop it on beat 6's row (no scenes yet).
  await page.getByRole('article', { name: 'Scene 2' }).locator('.card-heading').dragTo(beat(page, 6).locator('.card-grid'));
  await expect.poll(() => headingsIn(page, 6)).toEqual(['EXT. STREET - NIGHT']);
  await expect.poll(() => headingsIn(page, 2)).toEqual([]);
  // Card onto card: scene 1 (Unassigned) dropped on the card now in beat 6 goes in front of it.
  await page.getByRole('article', { name: 'Scene 1' }).locator('.card-heading').dragTo(page.getByRole('article', { name: 'Scene 2' }));
  await expect.poll(() => headingsIn(page, 6)).toEqual(['INT. KITCHEN - DAY', 'EXT. STREET - NIGHT']);
});

test('US-092-AC2: opening and closing the Move menu with the mouse leaves focus on the Move button when a click does not focus buttons (macOS WebKit)', async ({ page }) => {
  await macButtons(page);
  await ownerScript(page);
  const move = page.getByRole('button', { name: 'Move scene 1' });
  await move.click();
  await expect(page.getByRole('menu', { name: 'Move scene 1' })).toBeVisible();
  await move.click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(move).toBeFocused();
  // Picking an item with the mouse: focus goes back to that card's Move button too.
  await move.click();
  await page.getByRole('menuitem', { name: /^Beat 3:/ }).click();
  await expect.poll(() => headingsIn(page, 3)).toEqual(['INT. KITCHEN - DAY']);
  // The kitchen scene now follows beat 2's scene, so it is scene 2.
  await expect(beat(page, 3).getByRole('button', { name: 'Move scene 2' })).toBeFocused();
});
