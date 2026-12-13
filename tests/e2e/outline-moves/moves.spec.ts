import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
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

test('US-057-AC1: block widths are proportional to scene lengths in eighths', async ({ page }) => {
  await openLateOutline(page);
  const sizes = await page.locator('.shape-scene').evaluateAll((els) =>
    els.map((e) => ({ w: e.getBoundingClientRect().width, grow: Number((e as HTMLElement).style.flexGrow) })),
  );
  expect(sizes).toHaveLength(6);
  const perEighth = sizes.map((s) => s.w / s.grow);
  for (const p of perEighth) expect(Math.abs(p - perEighth[0]!)).toBeLessThan(1);
});

test('US-057-AC4: clicking a block in the strip scrolls that scene\'s card into view', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openLateOutline(page);
  const target = page.getByRole('article', { name: 'Scene 6' });
  await expect(target).not.toBeInViewport();
  await page.locator('.shape-scene').nth(5).click();
  await expect(target).toBeInViewport();
});
