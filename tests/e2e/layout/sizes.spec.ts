import { expect, test } from '@playwright/test';
import { layoutAudit, openScreen, SCREENS, SIZES } from './audit';

// US-091 at the three named window sizes, on the production build with fake drivers. The audit is
// geometric (bounding boxes, the element at each control's centre, clipping ancestors); how the
// screens look is the owner's to judge.

for (const size of SIZES) {
  for (const screen of SCREENS) {
    test(`US-091-AC2: at ${size.width}×${size.height} every control on ${screen} is reachable and no text overlaps or is cut off`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openScreen(page, screen);
      const findings = await layoutAudit(page);
      expect(findings).toEqual([]);
    });
  }
}

test('US-091-AC2: the audit itself reports a covered control, clipped text, and overlapping text', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openScreen(page, 'Script');
  // A switcher button too narrow for its label (cut off).
  await page.addStyleTag({ content: '.switcher button:first-child { width: 14px; overflow: hidden; white-space: nowrap; }' });
  // A bar laid over the top bar: its text, on the same line as the app name, overlaps it and covers the controls.
  await page.evaluate(() => {
    const cover = document.createElement('div');
    cover.textContent = 'Page One cover';
    Object.assign(cover.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '52px', lineHeight: '52px', paddingLeft: '48px', boxSizing: 'border-box', zIndex: '9', background: 'white' });
    document.body.append(cover);
  });
  const kinds = new Set((await layoutAudit(page)).map((f) => f.kind));
  expect([...kinds].sort()).toEqual(['cut-off', 'overlap', 'unreachable']);
});
