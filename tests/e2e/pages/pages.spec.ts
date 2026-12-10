import { expect, test, type Page } from '@playwright/test';
import { load, open, type Line } from '../editor/support';
import { COLUMNS } from '../../../src/core/layout';
import { wrapSpans } from '../../../src/core/layout/wrap';
import type { ElementType } from '../../../src/core/model';

// Pages in the editor on the production build (fake drivers). Appearance itself is the owner's to judge.

const long = 'The lights of the diner flicker over the counter while the rain keeps on falling outside';
/** Four pages: Actions of two lines, and speeches. */
function script(): Line[] {
  const out: Line[] = [];
  for (let i = 0; i < 14; i++) {
    const n = String.fromCharCode(65 + i); // letters, so no page number text ("2.") is ever script text
    out.push(['scene_heading', `INT. DINER ${n} - NIGHT`], ['action', `${long} ${n}.`], ['character', 'MAYA'], ['dialog', `${long}, she says ${n}.`]);
  }
  return out;
}

const markers = (page: Page) => page.locator('.script-editor .page-break');

async function setZoom(page: Page, z: number) {
  await page.getByRole('combobox', { name: 'Zoom' }).selectOption(String(z));
  await expect(page.locator('.script-page')).toHaveAttribute('style', new RegExp(`--zoom: ${z / 100}`));
}

/** Rendered line count of every script line, from the browser's own line boxes. */
const renderedLines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.script-editor > p')].map((p) => {
      const lh = parseFloat(getComputedStyle(p).lineHeight);
      return Math.round(p.getBoundingClientRect().height / lh);
    }),
  );

test('US-042-AC2: a page break marker cannot be selected, typed into, or deleted in the browser', async ({ page }) => {
  await open(page);
  await load(page, script());
  await expect(markers(page)).toHaveCount(3);
  const marker = markers(page).first();
  await expect(marker).toContainText('2.');
  const textBefore = await page.evaluate(() => window.__pageOneEditor!.view.state.doc.textContent);

  await marker.locator('.page-number').click();
  await page.keyboard.type('X');
  await expect(marker).not.toContainText('X');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Delete');
  await marker.locator('.page-gap').dblclick();
  await page.keyboard.type('Y');
  await expect(marker).not.toContainText('Y');
  await expect(marker).toContainText('2.');
  // Whatever was typed went into script lines; the document holds script lines only.
  const nodes = await page.evaluate(() => {
    const names = new Set<string>();
    window.__pageOneEditor!.view.state.doc.forEach((n) => names.add(n.type.name));
    return [...names];
  });
  expect(nodes).toEqual(['element']);
  const textAfter = await page.evaluate(() => window.__pageOneEditor!.view.state.doc.textContent);
  expect(textAfter).not.toMatch(/\d\./);
  expect(textAfter.replace(/[XY]/g, '').length).toBeLessThanOrEqual(textBefore.length);
  // The browser's own selection never contains the marker.
  await page.keyboard.press('ControlOrMeta+a');
  const selected = await page.evaluate(() => {
    const sel = window.getSelection()!;
    return [...document.querySelectorAll('.page-break')].some((m) => sel.containsNode(m, true) && getComputedStyle(m).userSelect !== 'none');
  });
  expect(selected).toBe(false);
});

test('US-030-AC1: zoom levels 100%, 125%, 150%, 200% scale the page and its text', async ({ page }) => {
  await open(page);
  await load(page, script());
  const measure = () =>
    page.evaluate(() => {
      const pageBox = document.querySelector('.script-page')!.getBoundingClientRect();
      const line = document.querySelector<HTMLElement>('.script-editor > p')!;
      return { width: pageBox.width, font: parseFloat(getComputedStyle(line).fontSize), lineHeight: parseFloat(getComputedStyle(line).lineHeight) };
    });
  for (const z of [100, 125, 150, 200]) {
    await setZoom(page, z);
    const m = await measure();
    expect(m.width).toBeCloseTo(816 * (z / 100), 0);
    expect(m.font).toBeCloseTo(16 * (z / 100), 1);
    expect(m.lineHeight).toBeCloseTo(16 * (z / 100), 1);
  }
});

test('US-030-AC2: zoom never changes line breaks or page breaks', async ({ page }) => {
  await open(page);
  await load(page, script());
  const breaksAt = () =>
    page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.script-editor .page-break')].map((m) => `${m.dataset.page}@${m.dataset.at}`));
  // The line breaks the layout engine gives every script line; the page must show exactly these at every zoom.
  const engine = script().map(([type, text]) => wrapSpans([{ text }], COLUMNS[type as ElementType].width).length);
  expect(engine.some((n) => n > 2)).toBe(true);
  await page.evaluate(() => document.fonts.load('16px "Courier Prime"'));
  const base = { lines: await renderedLines(page), breaks: await breaksAt() };
  expect(base.lines).toEqual(engine);
  for (const z of [125, 150, 200, 100]) {
    await setZoom(page, z);
    expect(await renderedLines(page)).toEqual(engine);
    expect(await breaksAt()).toEqual(base.breaks);
  }
});

test('US-030-AC3: at 200% and 1024x640 the page scrolls horizontally inside its area and all controls stay reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
  await load(page, script());
  await setZoom(page, 200);
  const area = await page.evaluate(() => {
    const s = document.querySelector<HTMLElement>('.script-scroll')!;
    return { scrollW: s.scrollWidth, clientW: s.clientWidth, docW: document.documentElement.scrollWidth, winW: window.innerWidth };
  });
  expect(area.scrollW).toBeGreaterThan(area.clientW);
  expect(area.docW).toBeLessThanOrEqual(area.winW);
  // Scrolling the page area sideways moves the page, not the window.
  await page.locator('.script-scroll').evaluate((s) => s.scrollTo({ left: 400 }));
  expect(await page.locator('.script-scroll').evaluate((s) => s.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
  // Every control is inside the window and can be used.
  const controls = page.locator('.element-bar button, .emphasis-bar button, [aria-label="Zoom"], .menubar button');
  const n = await controls.count();
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) {
    const box = (await controls.nth(i).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1024);
    expect(box.y + box.height).toBeLessThanOrEqual(640);
  }
  await expect(page.getByTestId('page-status')).toBeInViewport();
  await page.getByRole('combobox', { name: 'Zoom' }).selectOption('100');
  await expect(page.locator('.script-page')).toHaveAttribute('style', /--zoom: 1(;|$)/);
});
