import { expect, test, type Page } from '@playwright/test';
import { open } from '../editor/support';

const PATH = '/scripts/Test.fountain';
const para = (n: number) => `Line ${n} of the long script.`;
const script = (lines: string[]) => lines.map((l) => `${l}\n\n`).join('');
const LONG = Array.from({ length: 200 }, (_, i) => para(i + 1));

/** An outside tool writes the file; the fake clock runs the 150 ms settle and the 50 ms re-read. */
async function outsideWrite(page: Page, text: string): Promise<void> {
  await page.evaluate(async ({ path, text }) => {
    const p = window.__pageOne!.ctx.platform as unknown as {
      fs: { outsideWrite(path: string, text: string): void };
      clock: { advance(ms: number): void };
    };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    p.fs.outsideWrite(path, text);
    for (const ms of [0, 150, 50]) {
      p.clock.advance(ms);
      for (let i = 0; i < 10; i++) await tick();
    }
  }, { path: PATH, text });
}

const topOf = (page: Page, text: string) =>
  page.evaluate((t) => {
    const p = [...document.querySelectorAll('.script-editor > *')].find((e) => e.textContent === t) as HTMLElement | undefined;
    return p ? p.getBoundingClientRect().top : null;
  }, text);

test('US-073-AC3: the scroll position does not jump when the change is outside the visible area', async ({ page }) => {
  await open(page);
  // WKWebView (macOS) has no scroll anchoring; switch Chromium's off too so both engines test the app's own anchoring.
  await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  await outsideWrite(page, script(LONG));
  await expect(page.locator('.script-editor > p', { hasText: para(200) })).toHaveCount(1);
  // Scroll so that line 100 is on screen, well below the top of the script.
  await page.evaluate((t) => {
    const p = [...document.querySelectorAll('.script-editor > *')].find((e) => e.textContent === t) as HTMLElement;
    p.scrollIntoView({ block: 'center' });
  }, para(100));
  const before = await topOf(page, para(100));
  const scrollBefore = await page.evaluate(() => document.querySelector('.script-scroll')!.scrollTop);
  expect(scrollBefore).toBeGreaterThan(0);
  // Outside: five paragraphs added far above the visible area, one paragraph changed far below it.
  const changed = [...LONG];
  changed.splice(5, 0, ...Array.from({ length: 5 }, (_, i) => `Added above ${i + 1}.`));
  changed[changed.length - 5] = 'Changed far below.';
  await outsideWrite(page, script(changed));
  await expect(page.locator('.script-editor > p', { hasText: 'Added above 5.' })).toHaveCount(1);
  await expect(page.locator('.script-editor > p', { hasText: 'Changed far below.' })).toHaveCount(1);
  const after = await topOf(page, para(100));
  expect(after).not.toBeNull();
  expect(Math.abs(after! - before!)).toBeLessThanOrEqual(1);
});
