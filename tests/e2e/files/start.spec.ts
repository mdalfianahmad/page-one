import { expect, test } from '@playwright/test';

test('US-003-AC2: no network request before the start screen is seen, other than the app files', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Start' }).getByRole('button', { name: 'New script' })).toBeVisible();
  const origin = new URL(baseURL!).origin;
  expect(requests.length).toBeGreaterThan(0);
  // Only the app's own files are loaded; fonts are bundled. (The fake updater makes no request.)
  expect(requests.filter((u) => !u.startsWith(origin + '/') && !u.startsWith('data:'))).toEqual([]);
});
