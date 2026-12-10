import { expect, test, type Page } from '@playwright/test';
import { openScreen } from './audit';

// US-091-AC3 on the production build with fake drivers: real layout at the largest named size.

/** The page's box and the box of the column it sits in (the area right of the navigator). */
const boxes = (page: Page) =>
  page.evaluate(() => {
    const p = document.querySelector('.script-page')!.getBoundingClientRect();
    const c = document.querySelector('.script-scroll')!;
    const cr = c.getBoundingClientRect();
    // The column's content width, without a vertical scroll bar.
    return { left: p.left, right: p.right, width: p.width, colLeft: cr.left, colRight: cr.left + c.clientWidth };
  });

test('US-091-AC3: at 2560×1440 the page stays centred at its true width and does not stretch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScreen(page, 'Script');
  const common = await boxes(page);
  await page.setViewportSize({ width: 2560, height: 1440 });
  await expect.poll(async () => (await boxes(page)).colRight).toBeGreaterThan(2000);
  const large = await boxes(page);
  // True width: US Letter, 8.5 in at 96 px per inch, at 100% zoom.
  expect(large.width).toBeCloseTo(816, 0);
  expect(large.width).toBeCloseTo(common.width, 0);
  // Centred in its column: the space on the left equals the space on the right.
  expect(Math.abs(large.left - large.colLeft - (large.colRight - large.right))).toBeLessThanOrEqual(1);
});
