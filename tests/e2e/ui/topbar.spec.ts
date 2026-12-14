import { expect, test } from '@playwright/test';
import { open } from '../editor/support';

const centreOffset = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const bar = document.querySelector('.topbar')!.getBoundingClientRect();
    const sw = document.querySelector('.switcher')!.getBoundingClientRect();
    return Math.abs(sw.left + sw.width / 2 - (bar.left + bar.width / 2));
  });

for (const width of [1024, 1440]) {
  test(`US-091-AC6: at ${width} wide the view switcher is centred in the top bar, with or without the in-window menu`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    // Windows: 16px sides and the in-window menu.
    await page.evaluate(() => (document.documentElement.dataset.os = 'windows'));
    expect(await centreOffset(page)).toBeLessThanOrEqual(1);
    await page.evaluate(() => (document.documentElement.dataset.os = 'macos'));
    // As on macOS, where the menus are in the system menu bar (US-099).
    await page.evaluate(() => document.querySelector('.menubar')?.remove());
    expect(await centreOffset(page)).toBeLessThanOrEqual(1);
  });
}
