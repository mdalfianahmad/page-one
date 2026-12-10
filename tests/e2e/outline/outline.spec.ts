import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { editorFocused, open } from '../editor/support';

// The Outline on the production build (fake drivers): real layout at named window sizes.
// Appearance itself is the owner's to judge.

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));

async function openLateOutline(page: Page) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
}

test('US-050-AC1: each beat row shows its scenes as cards to the right of the beat', async ({ page }) => {
  await openLateOutline(page);
  const rowsWithCards = page.locator('.outline-row[data-beat]:has(.scene-card)');
  await expect(rowsWithCards).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const r = rowsWithCards.nth(i);
    const beatBox = (await r.locator('.beat-column').boundingBox())!;
    const cards = r.locator('.scene-card');
    for (let c = 0; c < (await cards.count()); c++) {
      const box = (await cards.nth(c).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(beatBox.x + beatBox.width);
    }
  }
});

test('US-050-AC4: at 1024×640 every beat and card is reachable by vertical scrolling, with no horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openLateOutline(page);
  const scroller = page.locator('.outline-scroll');
  const widths = await scroller.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
  expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  const doc = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(doc.scroll).toBeLessThanOrEqual(doc.client);
  const items = page.locator('.outline-row[data-beat] .beat-column, .scene-card');
  const n = await items.count();
  expect(n).toBe(7 + 6);
  for (let i = 0; i < n; i++) {
    const item = items.nth(i);
    await item.scrollIntoViewIfNeeded();
    const box = (await item.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1024);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeLessThan(640);
  }
  // Only vertical scrolling happened.
  expect(await scroller.evaluate((e) => e.scrollLeft)).toBe(0);
  expect(await scroller.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
});

test('US-053-AC1: "Write this beat" shows Script with the cursor in a new empty heading before beat 3, ready for typing', async ({ page }) => {
  await openLateOutline(page);
  await page.getByRole('region', { name: 'Beat 2' }).getByRole('button', { name: 'Write this beat' }).click();
  await expect(page.getByRole('region', { name: 'Script' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Outline' })).toHaveCount(0);
  expect(await editorFocused(page)).toBe(true);
  await page.keyboard.type('INT. ROOF - NIGHT');
  const around = await page.evaluate(() => {
    const v = window.__pageOneEditor!.view;
    const i = v.state.selection.$head.index(0);
    const label = (n: number) => {
      const node = v.state.doc.child(n);
      return node.type.name === 'opaque' ? `beat:${(node.attrs.block as { title: string }).title}` : `${node.attrs.type as string}:${node.textContent}`;
    };
    return [label(i - 1), label(i), label(i + 1)];
  });
  expect(around).toEqual(['beat:Every day', 'scene_heading:INT. ROOF - NIGHT', 'beat:Until one day']);
});
