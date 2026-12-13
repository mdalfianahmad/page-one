import { expect, test, type Page } from '@playwright/test';
import type {} from '../../../src/app/boot'; // declares window.__pageOne

// Engine check for the one new browser API of the panel (TESTING.md): the Copy buttons use
// navigator.clipboard.writeText, falling back to document.execCommand('copy') on the read-only field.
// Both are exercised here from a real click (a user gesture), in this engine, on the production build,
// and read back by pasting into a field. The self-test check `clipboard` runs the same probe in the app.

const PATH_TEXT = 'claude mcp add page-one -- "C:\\Users\\A B\\page-one.exe" --mcp';

async function pasteInto(page: Page): Promise<string> {
  await page.click('#probe-dst');
  await page.fill('#probe-dst', '');
  await page.keyboard.press('ControlOrMeta+V');
  return page.inputValue('#probe-dst');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
  await page.evaluate((text) => {
    const w = window as unknown as { probe: Record<string, unknown> };
    w.probe = {};
    const src = Object.assign(document.createElement('textarea'), { id: 'probe-src', readOnly: true, value: text });
    const dst = Object.assign(document.createElement('textarea'), { id: 'probe-dst' });
    const viaWrite = Object.assign(document.createElement('button'), { id: 'probe-write', textContent: 'write' });
    const viaExec = Object.assign(document.createElement('button'), { id: 'probe-exec', textContent: 'exec' });
    viaWrite.onclick = () =>
      void navigator.clipboard.writeText(`${text} (writeText)`).then(
        () => (w.probe.write = 'ok'),
        (e: unknown) => (w.probe.write = String(e)),
      );
    viaExec.onclick = () => {
      src.focus();
      src.select();
      w.probe.exec = document.execCommand('copy');
    };
    document.body.append(src, dst, viaWrite, viaExec);
  }, PATH_TEXT);
});

test('US-100-AC5: engine check: navigator.clipboard.writeText places text on the clipboard from a click', async ({ page, context, browserName }) => {
  // Playwright's Chromium denies writeText unless the context holds clipboard-write (recorded in M3's
  // deviations); WebKit allows it from the click. The Copy button falls back to execCommand when it is denied.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
  await page.click('#probe-write');
  await expect.poll(() => page.evaluate(() => (window as unknown as { probe: { write?: string } }).probe.write)).toBe('ok');
  expect(await pasteInto(page)).toBe(`${PATH_TEXT} (writeText)`);
});

test('US-100-AC5: engine check: document.execCommand("copy") on a selected read-only field places its text on the clipboard', async ({ page }) => {
  await page.click('#probe-exec');
  expect(await page.evaluate(() => (window as unknown as { probe: { exec?: boolean } }).probe.exec)).toBe(true);
  expect(await pasteInto(page)).toBe(PATH_TEXT);
});

test('US-100-AC5: engine check: the in-app self-test check "clipboard" passes in this engine', async ({ page }) => {
  const result = await page.evaluate(async () => (await window.__pageOne!.runSelfTest()).find((r) => r.name === 'clipboard'));
  expect(result?.pass).toBe(true);
  expect(result?.detail).toContain('writeText');
});
