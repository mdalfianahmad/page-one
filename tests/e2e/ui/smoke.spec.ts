import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { open } from '../editor/support';

// Defects from the owner's smoke test of main, on the production build with fake drivers.
// These measure geometry and computed colours; how the screens look is the owner's to judge.

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));
const feature = read(readFileSync(new URL('../../../fixtures/feature-120.fountain', import.meta.url), 'utf8'));

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function setTheme(page: Page, theme: 'light' | 'dark' | 'system') {
  await page.evaluate((t) => window.__pageOne!.ctx.settings.set('view.theme', t), theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

/** WCAG contrast of each element's text colour against the first opaque background behind it. */
async function contrasts(page: Page, selector: string): Promise<{ text: string; ratio: number }[]> {
  return page.evaluate((sel) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const bg = (el: Element | null): number[] => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length >= 3 && (c.length < 4 || c[3] === 1)) return c;
      }
      return [255, 255, 255];
    };
    return [...document.querySelectorAll(sel)].map((el) => {
      const a = lum(rgb(getComputedStyle(el).color));
      const b = lum(bg(el));
      return { text: el.textContent ?? '', ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 };
    });
  }, selector);
}

const THEMES = [
  { theme: 'light', os: 'light' },
  { theme: 'dark', os: 'light' },
  { theme: 'system', os: 'dark' },
  { theme: 'system', os: 'light' },
] as const;
for (const { theme, os } of THEMES) {
  test(`US-064-AC2: in the ${theme} theme (system ${os}) the status-bar key chips and their element names meet 4.5:1`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: os });
    await open(page);
    await setTheme(page, theme);
    const chips = await contrasts(page, '[data-testid="key-hints"] kbd, [data-testid="key-hints"] .key-hint-target');
    expect(chips.map((c) => c.text)).toEqual(['Enter', 'Action', 'Tab', 'Action', 'Shift+Tab', 'Action']);
    for (const c of chips) expect(c.ratio, c.text).toBeGreaterThanOrEqual(4.5);
    // The keycaps in an open menu and in the focus bar too.
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const menu = await contrasts(page, '.menu-item kbd');
    expect(menu.length).toBeGreaterThan(0);
    for (const c of menu) expect(c.ratio, c.text).toBeGreaterThanOrEqual(4.5);
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'Focus', exact: true }).click();
    const pill = await contrasts(page, '.focus-bar kbd, .focus-element');
    expect(pill.length).toBe(2);
    for (const c of pill) expect(c.ratio, c.text).toBeGreaterThanOrEqual(4.5);
  });
}

for (const size of [{ width: 1024, height: 640 }, { width: 1440, height: 900 }]) {
  test(`US-091-AC2: at ${size.width}×${size.height} notices sit above the status bar and never cover the key hints`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    for (let i = 1; i <= 4; i++) await page.evaluate((n) => window.__pageOne!.notify(`Notice number ${n} with a fairly long line of text`, `k${n}`), i);
    const region = page.getByTestId('notice-region');
    await expect(region.locator('.notice')).toHaveCount(3);
    const status = await box(page.locator('.script-status'));
    const hints = await box(page.getByTestId('key-hints'));
    const r = await box(region);
    expect(r.y + r.height).toBeLessThanOrEqual(status.y);
    expect(overlaps(r, hints)).toBe(false);
    // Still bottom-right: its right edge near the window's, its bottom close above the status bar.
    expect(size.width - (r.x + r.width)).toBeLessThanOrEqual(24);
    expect(status.y - (r.y + r.height)).toBeLessThanOrEqual(24);
    // The Outline has only the app status bar; notices sit above it as well.
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
    const footer = await box(page.locator('footer.statusbar'));
    const r2 = await box(region);
    expect(r2.y + r2.height).toBeLessThanOrEqual(footer.y);
  });
}

test('US-091-AC2: at 1024×640 each outline card footer keeps storyline, length, and Move apart and aligned', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  const cards = page.locator('.scene-card');
  await expect(cards).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const foot = cards.nth(i).locator('.card-foot');
    await foot.scrollIntoViewIfNeeded();
    const parts = [await box(foot.locator('.storyline-label')), await box(foot.locator('.card-length')), await box(foot.locator('.move-button'))];
    const card = await box(cards.nth(i));
    for (const p of parts) {
      expect(p.x).toBeGreaterThanOrEqual(card.x);
      expect(p.x + p.width).toBeLessThanOrEqual(card.x + card.width);
    }
    for (let a = 0; a < parts.length; a++)
      for (let b = a + 1; b < parts.length; b++) {
        const [p, q] = [parts[a]!, parts[b]!];
        expect(overlaps(p, q), `card ${i + 1}: parts ${a} and ${b} overlap`).toBe(false);
        const sameRow = Math.abs(p.y + p.height / 2 - (q.y + q.height / 2)) < Math.max(p.height, q.height) / 2;
        if (sameRow) {
          // A visible gap, and the same vertical centre.
          const gap = p.x < q.x ? q.x - (p.x + p.width) : p.x - (q.x + q.width);
          expect(gap, `card ${i + 1}: gap between parts ${a} and ${b}`).toBeGreaterThanOrEqual(6);
          expect(Math.abs(p.y + p.height / 2 - (q.y + q.height / 2)), `card ${i + 1}: centres of ${a} and ${b}`).toBeLessThanOrEqual(1.5);
        } else {
          const gap = p.y < q.y ? q.y - (p.y + p.height) : p.y - (q.y + q.height);
          expect(gap).toBeGreaterThanOrEqual(2);
        }
      }
  }
});

test('UI: in focus mode the line being typed stays visible above the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), feature as unknown);
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  const bar = page.getByRole('region', { name: 'Focus bar' });
  await expect(bar).toBeVisible();
  const pill = await box(bar);
  // Click the last line with text that sits wholly above the bar, as a writer would, then write on below it.
  const target = await page.evaluate((top) => {
    const ps = [...document.querySelectorAll('.script-editor > p')];
    let best = -1;
    ps.forEach((p, i) => {
      const r = p.getBoundingClientRect();
      if (r.height > 0 && r.top >= 0 && r.bottom <= top && (p.textContent ?? '').length > 0) best = i;
    });
    return best;
  }, pill.y);
  expect(target).toBeGreaterThan(-1);
  const line = page.locator('.script-editor > p').nth(target);
  const lb = await box(line);
  await page.mouse.click(lb.x + 20, lb.y + lb.height - 4);
  await page.keyboard.press('End');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await page.keyboard.type('Typed at the bottom');
  }
  expect(await page.evaluate(() => document.activeElement === window.__pageOneEditor!.view.dom)).toBe(true);
  expect(await page.evaluate(() => window.__pageOneEditor!.view.state.selection.$head.index(0))).toBeGreaterThan(target);
  const caret = await page.evaluate(() => {
    const v = window.__pageOneEditor!.view;
    const c = v.coordsAtPos(v.state.selection.head);
    return { top: c.top, bottom: c.bottom };
  });
  expect(caret.top).toBeGreaterThanOrEqual(0);
  expect(caret.bottom).toBeLessThanOrEqual(pill.y);
});
