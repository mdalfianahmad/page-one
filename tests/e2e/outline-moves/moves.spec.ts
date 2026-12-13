import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { scenes } from '../../../src/core/derive';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import type { Doc } from '../../../src/core/model';
import { blockWidth } from '../../../src/features/storyshape/scale';
import { open } from '../editor/support';

// Scene moves, the story shape strip, and storylines on the production build (fake drivers), with real
// drag and drop and real layout. Appearance itself is the owner's to judge.

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));

async function openLateOutline(page: Page) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
}

const headings = (page: Page) => page.locator('.scene-card .card-heading').allTextContents();

test('US-055-AC1: a real drag of scene 4 onto scene 2 moves it there and renumbers the cards', async ({ page }) => {
  await openLateOutline(page);
  const before = await headings(page);
  await page.getByRole('article', { name: 'Scene 4' }).locator('.card-heading').dragTo(page.getByRole('article', { name: 'Scene 2' }));
  await expect.poll(() => headings(page)).toEqual([before[0], before[3], before[1], before[2], before[4], before[5]]);
  await expect(page.locator('.scene-card .card-number')).toHaveText(['1', '2', '3', '4', '5', '6']);
});

test('US-057-AC1: block widths are proportional to scene lengths in eighths, on one scale with a floor', async ({ page }) => {
  await openLateOutline(page);
  const sizes = await page.locator('.shape-scene').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(sizes).toHaveLength(6);
  const doc = late as Doc;
  const want = scenes(doc, layout(doc, { paper: doc.paper ?? 'letter' })).map((s) => blockWidth(s.eighths, 6));
  sizes.forEach((w, i) => expect(Math.abs(w - want[i]!)).toBeLessThan(0.5));
});

test('US-057-AC4: clicking a block in the strip scrolls that scene\'s card into view', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openLateOutline(page);
  const target = page.getByRole('article', { name: 'Scene 6' });
  await expect(target).not.toBeInViewport();
  await page.locator('.shape-scene').nth(5).click();
  await expect(target).toBeInViewport();
});

/** Presses on scene 4's heading and moves 30px with the button held: a live drag. */
async function startDragOf4(page: Page) {
  await page.evaluate(() => {
    window.addEventListener('pointerdown', (e) => ((window as unknown as { pid: number }).pid = e.pointerId), { capture: true, once: true });
  });
  const grip = page.getByRole('article', { name: 'Scene 4' }).locator('.card-heading');
  await grip.scrollIntoViewIfNeeded();
  const box = (await grip.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y + box.height / 2 - 30, { steps: 3 });
  await expect(page.locator('html')).toHaveAttribute('data-scene-drag');
}

/** The late release over scene 2 and a click into scene 2's summary field move nothing. */
async function nothingMoves(page: Page, before: string[]) {
  await expect(page.locator('html')).not.toHaveAttribute('data-scene-drag');
  await expect(page.locator('[data-drop-target], [data-dragging]')).toHaveCount(0);
  await page.getByRole('article', { name: 'Scene 2' }).scrollIntoViewIfNeeded();
  const two = (await page.getByRole('article', { name: 'Scene 2' }).boundingBox())!;
  await page.mouse.move(two.x + two.width / 2, two.y + 10, { steps: 3 });
  await page.mouse.up();
  await page.getByRole('textbox', { name: 'Scene 2 summary' }).click();
  await page.keyboard.press('Escape');
  expect(await headings(page)).toEqual(before);
}

test('US-055-AC1: a drag interrupted by the window losing focus is cancelled, and the next click into another scene moves nothing', async ({ page }) => {
  await openLateOutline(page);
  const before = await headings(page);
  await startDragOf4(page);
  await page.evaluate(() => window.dispatchEvent(new FocusEvent('blur')));
  await nothingMoves(page, before);
});

test('US-055-AC1: a drag holds pointer capture, and losing it cancels the drag without a move', async ({ page }) => {
  await openLateOutline(page);
  const before = await headings(page);
  await startDragOf4(page);
  const held = await page.evaluate(() => {
    const id = (window as unknown as { pid: number }).pid;
    const el = document.querySelector<HTMLElement>('[data-dragging]')!;
    const had = el.hasPointerCapture(id);
    el.releasePointerCapture(id);
    return had;
  });
  expect(held).toBe(true);
  // The engine reports the loss with the pointer's next event.
  await page.mouse.move(20, 200, { steps: 2 });
  await nothingMoves(page, before);
});
