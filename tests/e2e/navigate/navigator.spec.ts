import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { cursor, editorFocused, open } from '../editor/support';

// The scene navigator on the production build (fake drivers): real scrolling and real window widths.
// Appearance itself is the owner's to judge.

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));

async function openLate(page: Page) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await expect(page.locator('[data-scene]')).toHaveCount(6);
}

const nav = (page: Page) => page.getByRole('complementary', { name: 'Scenes' });
const toggle = (page: Page) => page.getByRole('button', { name: 'Show scenes' });
const headingIndex = (page: Page, text: string, nth: number) =>
  page.evaluate(
    ([t, n]) => {
      const found: number[] = [];
      window.__pageOneEditor!.view.state.doc.forEach((node, _o, i) => {
        if (node.attrs.type === 'scene_heading' && node.textContent === t) found.push(i);
      });
      return found[n as number]!;
    },
    [text, nth] as const,
  );

test('US-031-AC2: clicking a scene scrolls the script to its heading and places the cursor there', async ({ page }) => {
  await openLate(page);
  const scroller = page.locator('.script-scroll');
  expect(await scroller.evaluate((e) => e.scrollTop)).toBe(0);
  // Scene 6 is the second LAUNDROMAT scene, far below the first screen.
  await nav(page).locator('[data-scene]').nth(5).click();
  const index = await headingIndex(page, 'INT. LAUNDROMAT - NIGHT', 1);
  expect(await cursor(page)).toEqual({ line: index, offset: 0 });
  expect(await editorFocused(page)).toBe(true);
  expect(await scroller.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  const heading = page.locator('.script-editor > p').nth(index);
  const box = (await heading.boundingBox())!;
  const view = (await scroller.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(view.y);
  expect(box.y + box.height).toBeLessThanOrEqual(view.y + view.height);
});

test('US-031-AC4: at 1440 wide the navigator sits beside the page, with no collapse button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLate(page);
  await expect(nav(page)).toBeVisible();
  await expect(toggle(page)).toBeHidden();
  const n = (await nav(page).boundingBox())!;
  const p = (await page.locator('.script-page').boundingBox())!;
  expect(n.x + n.width).toBeLessThanOrEqual(p.x);
});

test('US-031-AC4: below 1100 wide the navigator collapses to a button', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await openLate(page);
  await expect(nav(page)).toBeVisible();
  await expect(toggle(page)).toBeHidden();
  await page.setViewportSize({ width: 1099, height: 800 });
  await expect(nav(page)).toBeHidden();
  await expect(toggle(page)).toBeVisible();
});

test('US-031-AC4: at 1024×640 the navigator opens over the page and closes on selection', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openLate(page);
  await expect(nav(page)).toBeHidden();
  const before = (await page.locator('.script-page').boundingBox())!;
  await toggle(page).click();
  await expect(nav(page)).toBeVisible();
  const n = (await nav(page).boundingBox())!;
  const after = (await page.locator('.script-page').boundingBox())!;
  // Over the page: the page has not moved, and the open panel covers part of it.
  expect(after).toEqual(before);
  expect(n.x + n.width).toBeGreaterThan(after.x);
  await nav(page).locator('[data-scene]').nth(3).click();
  await expect(nav(page)).toBeHidden();
  const index = await headingIndex(page, 'INT. PRODUCTION OFFICE - DAY', 0);
  expect(await cursor(page)).toEqual({ line: index, offset: 0 });
});
