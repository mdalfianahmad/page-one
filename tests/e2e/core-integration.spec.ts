import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type {} from '../../src/app/boot'; // declares window.__pageOne

// The `core-integration` self-test check reads the fixtures, lays them out, and hashes the result inside the
// page, in this browser engine, on the production build. Expected values come from the committed goldens.
const golden = (name: string) => JSON.parse(readFileSync(new URL(`../golden/fixtures/${name}.json`, import.meta.url), 'utf8'));

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
});

const runCore = (page: import('@playwright/test').Page) =>
  page.evaluate(async () => (await window.__pageOne!.runSelfTest()).find((r) => r.name === 'core-integration'));

test('US-040-AC4: the serialised layout of late-shift.fountain has the golden SHA-256 in this engine', async ({ page }) => {
  const { sha256 } = golden('late-shift');
  const result = await runCore(page);
  expect(result?.pass).toBe(true);
  expect(result?.detail).toContain(`late-shift sha256 ${sha256}`);
});

test('US-041-AC4: feature-120.fountain gives the golden page count and first line of every page in this engine', async ({ page }) => {
  const { pageCount, firstLinesSha256 } = golden('feature-120');
  const result = await runCore(page);
  expect(result?.pass).toBe(true);
  expect(result?.detail).toContain(`feature-120 ${pageCount} pages, first lines sha256 ${firstLinesSha256}`);
});
