import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type {} from '../../src/app/boot'; // declares window.__pageOne
import { open as openScript } from './editor/support';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
});

test('US-094-AC1: typing continues into the editor while a notice appears', async ({ page }) => {
  await openScript(page); // the editor is shown once a script is open (the start screen comes first, US-003-AC1)
  const editor = page.getByTestId('probe-editor');
  await editor.click();
  await page.keyboard.type('FADE IN');
  await page.evaluate(() => window.__pageOne!.notify('Saved a recovery file'));
  await page.keyboard.type(' ON A DINER');
  await expect(page.getByTestId('notice-region')).toContainText('Saved a recovery file');
  await expect(editor).toHaveValue('FADE IN ON A DINER');
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('probe-editor');
  const box = await page.getByTestId('notice-region').boundingBox();
  const vp = page.viewportSize()!;
  expect(box!.x + box!.width).toBeGreaterThan(vp.width - 40); // bottom-right corner
  // Bottom edge just above the two 28px status bars (app and Script view), not over them.
  expect(box!.y + box!.height).toBeGreaterThan(vp.height - 80);
});

test('US-094-AC4: the app shell has no modal surface', async ({ page }) => {
  await page.evaluate(() => window.__pageOne!.notify('Hello'));
  expect(await page.locator('dialog, [aria-modal="true"], [role="dialog"], [role="alertdialog"]').count()).toBe(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('US-095-AC3: every registered self-test check passes in this engine on the production build, PDF font proof included', async ({ page }) => {
  const results = await page.evaluate(() => window.__pageOne!.runSelfTest());
  expect(results.find((r) => r.name === 'pdf-courier-prime')).toEqual({ name: 'pdf-courier-prime', pass: true, detail: expect.stringContaining('1 page') });
  expect(results.filter((r) => !r.pass)).toEqual([]);
  const failing = await page.evaluate(() => window.__pageOne!.runSelfTest(true));
  expect(failing.filter((r) => !r.pass).map((r) => r.name)).toEqual(['force-fail']);
});

test('US-095-AC2: in this engine, the self-test with the forced failure reports exactly the built-in check as failed, with its reason, and every other check still runs', async ({ page }) => {
  const normal = await page.evaluate(() => window.__pageOne!.runSelfTest());
  const failing = await page.evaluate(() => window.__pageOne!.runSelfTest(true));
  expect(failing.map((r) => r.name)).toEqual(normal.map((r) => r.name));
  const forced = failing.find((r) => r.name === 'force-fail');
  expect(forced).toMatchObject({ pass: false, detail: expect.stringMatching(/on purpose/) });
  expect(normal.find((r) => r.name === 'force-fail')).toMatchObject({ pass: true });
  expect(failing.filter((r) => r.name !== 'force-fail' && !r.pass)).toEqual([]);
});
