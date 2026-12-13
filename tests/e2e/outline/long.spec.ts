import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { PX_PER_EIGHTH } from '../../../src/features/storyshape/scale';
import { open } from '../editor/support';

// The Outline at feature length on the production build (fake drivers), with real layout.
// Appearance itself is the owner's to judge.

const feature = readFileSync(new URL('../../../fixtures/feature-120.fountain', import.meta.url), 'utf8');
const LONG = 'Faridah visits Hassan in the nursing home every day, and he no longer knows who she is, so she tells him small news anyway.';

/** feature-120 (20 beats, 237 scenes), optionally with a long description under every beat and a long summary under every scene. */
function featureDoc(withText: boolean) {
  const text = withText
    ? feature
        .split('\n')
        .flatMap((l) => (/^##\s/.test(l) || /^(INT|EXT)[. ]/.test(l) ? [l, '', `= ${LONG}`] : [l]))
        .join('\n')
    : feature;
  return read(text);
}

async function openFeature(page: Page, withText = false) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), featureDoc(withText) as unknown);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(20);
}

type Box = { x: number; y: number; w: number; h: number; clipped: boolean; text: string };
const boxes = (page: Page, sel: string) =>
  page.locator(sel).evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, clipped: e.scrollWidth > e.clientWidth + 0.5, text: e.textContent ?? '' };
    }),
  );
const overlap = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

test('US-057-AC5: at 1024×640 a feature-length strip wraps onto further lines with every number and beat name whole', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openFeature(page);
  const row = page.locator('.shape-row');
  const w = await row.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth, overflow: getComputedStyle(e).overflowX }));
  expect(w.scroll).toBeLessThanOrEqual(w.client);
  const scenes = await boxes(page, '.shape-scene');
  expect(scenes).toHaveLength(237);
  expect(scenes.map((s) => s.text)).toEqual(Array.from({ length: 237 }, (_, i) => String(i + 1)));
  for (const s of scenes) expect(s.clipped, `scene ${s.text}`).toBe(false);
  // More than one line of blocks.
  expect(new Set(scenes.map((s) => Math.round(s.y))).size).toBeGreaterThan(1);
  const names = await boxes(page, '.shape-beat-name');
  expect(names.map((n) => n.text)).toEqual(Array.from({ length: 20 }, (_, i) => `Beat ${i + 1}`));
  for (const n of names) expect(n.clipped, n.text).toBe(false);
  const all = [...scenes, ...names];
  const clashes: string[] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (overlap(all[i]!, all[j]!)) clashes.push(`${all[i]!.text} / ${all[j]!.text}`);
  expect(clashes).toEqual([]);
  // Every block stays inside the strip.
  const strip = (await row.boundingBox())!;
  for (const s of scenes) expect(s.x + s.w).toBeLessThanOrEqual(strip.x + strip.width + 0.5);
});

test('US-057-AC1: real block widths keep one scale per eighth above the minimum width', async ({ page }) => {
  await openFeature(page);
  const sizes = await page.locator('.shape-scene').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  const min = Math.min(...sizes);
  const big = sizes.filter((x) => x > min + 0.5);
  expect(big.length).toBeGreaterThan(0);
  // Every width above the floor is a whole number of eighths at the same scale.
  for (const x of big) expect(Math.abs(x / PX_PER_EIGHTH - Math.round(x / PX_PER_EIGHTH))).toBeLessThan(0.05);
});

test('US-050-AC5: the Beats and Scenes headings line up with the columns below', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openFeature(page);
  const heads = page.getByRole('group', { name: 'Columns' });
  await expect(heads.locator('.section-label')).toHaveText(['Beats', 'Scenes']);
  const beats = (await heads.locator('.section-label').nth(0).boundingBox())!;
  const scenes = (await heads.locator('.section-label').nth(1).boundingBox())!;
  const firstRow = page.locator('.outline-row[data-beat]').first();
  const col = (await firstRow.locator('.beat-column').boundingBox())!;
  const grid = (await firstRow.locator('.card-grid').boundingBox())!;
  expect(Math.abs(beats.x - col.x)).toBeLessThan(1);
  expect(Math.abs(scenes.x - grid.x)).toBeLessThan(1);
  expect(beats.y + beats.height).toBeLessThanOrEqual(col.y);
});

test('US-050-AC6: long beat descriptions and scene summaries show their whole text', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openFeature(page, true);
  const fields = page.locator('.outline-row[data-beat]').nth(1).locator('textarea.beat-description, textarea.card-summary');
  expect(await fields.count()).toBeGreaterThan(2);
  const sizes = await fields.evaluateAll((els) => els.map((e) => ({ scroll: e.scrollHeight, client: e.clientHeight, value: (e as HTMLTextAreaElement).value })));
  for (const s of sizes) {
    expect(s.value).toContain('anyway.');
    expect(s.scroll).toBeLessThanOrEqual(s.client);
  }
  // Typing more grows the field with it.
  const summary = page.locator('.outline-row[data-beat]').nth(1).locator('textarea.card-summary').first();
  await summary.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' And more, and more, and more, and more, and more, and more, and more, and more.');
  const after = await summary.evaluate((e) => ({ scroll: e.scrollHeight, client: e.clientHeight }));
  expect(after.scroll).toBeLessThanOrEqual(after.client);
  // Emptying it shrinks it; Escape brings the whole text back at full height.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  const empty = await summary.evaluate((e) => e.clientHeight);
  expect(empty).toBeLessThan(after.client);
  await page.keyboard.press('Escape');
  const restored = await summary.evaluate((e) => ({ scroll: e.scrollHeight, client: e.clientHeight, value: (e as HTMLTextAreaElement).value }));
  expect(restored.value).toContain('anyway.');
  expect(restored.scroll).toBeLessThanOrEqual(restored.client);
});

test('US-050-AC6: typing in the last summary keeps the Outline where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openFeature(page, true);
  const scroller = page.locator('.outline-scroll');
  await scroller.evaluate((e) => (e.scrollTop = e.scrollHeight));
  const last = page.locator('textarea.card-summary').last();
  await last.click();
  await page.keyboard.press('End');
  const before = await scroller.evaluate((e) => e.scrollTop);
  const tops: number[] = [];
  for (const ch of ' more words') {
    await page.keyboard.type(ch);
    tops.push(await scroller.evaluate((e) => e.scrollTop));
  }
  for (const t of tops) expect(t).toBeGreaterThanOrEqual(before - 1);
});
