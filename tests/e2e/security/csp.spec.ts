// US-079-AC4, behaviour in the browser engines: the content security policy the desktop build configures
// (src-tauri/tauri.conf.json `app.security.csp`) is served with the production build, and the engine
// itself refuses remote scripts, frames and network requests, while the app runs under it with no
// violation of its own. The webview adds hashes for Tauri's own scripts at run time; that part is not
// reproduced here (checked by the built app's self-test in CI only).
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../../src/app/boot';
import { open } from '../editor/support';

const conf = JSON.parse(readFileSync(new URL('../../../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const CSP: string = conf.app.security.csp;
const REMOTE = 'https://remote.page-one.invalid';

declare global {
  interface Window {
    __csp?: { directive: string; blocked: string }[];
  }
}

/** Serves every app document with the desktop CSP header; records violations and remote requests. */
async function withCsp(page: Page): Promise<string[]> {
  const remoteHits: string[] = [];
  await page.route(`${REMOTE}/**`, (route) => {
    remoteHits.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.__remoteRan = true;' });
  });
  await page.route((url) => !url.href.startsWith(REMOTE), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    return route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp!.push({ directive: e.effectiveDirective || e.violatedDirective, blocked: e.blockedURI }));
  });
  return remoteHits;
}

test('US-079-AC4: under its content security policy the app runs with no violation, and the engine blocks remote scripts, frames and requests', async ({ page }) => {
  const remoteHits = await withCsp(page);
  const header = page.waitForResponse((r) => r.request().resourceType() === 'document');
  await open(page);
  expect((await header).ok()).toBe(true);

  // The app itself, a script open and the whole self-test (fonts, PDF, layout) work under the policy.
  const results = await page.evaluate(() => window.__pageOne!.runSelfTest());
  expect(results.filter((r) => !r.pass)).toEqual([]);
  expect(await page.evaluate(() => window.__csp)).toEqual([]);

  // A remote script, a remote frame, and requests to a remote host are refused by the engine.
  await page.evaluate(async (remote) => {
    const s = document.createElement('script');
    s.src = `${remote}/x.js`;
    document.head.append(s);
    const f = document.createElement('iframe');
    f.src = `${remote}/frame.html`;
    document.body.append(f);
    await fetch(`${remote}/data.json`).catch(() => null);
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  }, REMOTE);
  await expect.poll(async () => (await page.evaluate(() => window.__csp!.map((v) => v.directive.replace(/-elem$/, '')))).sort()).toEqual(['connect-src', 'frame-src', 'script-src']);
  expect(await page.evaluate(() => (window as unknown as { __remoteRan?: boolean }).__remoteRan ?? false)).toBe(false);
  expect(remoteHits).toEqual([]);
});
