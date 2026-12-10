import type { Page } from '@playwright/test';
import type {} from '../../../src/views/script/index'; // declares window.__pageOneEditor

export type Line = [string, string];

/**
 * Launches the app and opens a new, empty script through the start screen, which is the first view
 * (US-003-AC1). The fake system save dialog answers with a path; the Free beat source is the default.
 */
export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
  await page.evaluate(() => {
    (window.__pageOne!.ctx.platform.dialog as unknown as { answers: string[] }).answers.push('/scripts/Test.fountain');
  });
  const start = page.getByRole('region', { name: 'Start' });
  await start.getByRole('button', { name: 'New script' }).click();
  await start.getByRole('button', { name: 'Choose name and folder' }).click();
  await page.waitForFunction(() => !!window.__pageOneEditor && !!document.querySelector('.script-editor'));
}

/** Loads lines into the editor as a script read from nowhere (builder-style blocks without src). */
export async function load(page: Page, lines: Line[]): Promise<void> {
  await page.evaluate((ls) => {
    window.__pageOneEditor!.load({
      titlePage: [], paper: null, scratchpad: '', eol: '\n', diagnostics: [],
      blocks: ls.map(([type, text], i) => ({ kind: 'element', id: `t${i}`, type, spans: text ? [{ text }] : [] })),
    } as never);
  }, lines);
}

/** Clicks into line `i` like a writer, then moves to its end. */
export async function clickLine(page: Page, i: number): Promise<void> {
  await page.locator('.script-editor > p').nth(i).click();
  await page.keyboard.press('End');
}

export const lines = (page: Page): Promise<Line[]> =>
  page.evaluate(() => {
    const out: [string, string][] = [];
    window.__pageOneEditor!.view.state.doc.forEach((n) => out.push([n.attrs.type as string, n.textContent]));
    return out;
  });

export const cursor = (page: Page) =>
  page.evaluate(() => {
    const $h = window.__pageOneEditor!.view.state.selection.$head;
    return { line: $h.index(0), offset: $h.parentOffset };
  });

export const editorFocused = (page: Page) => page.evaluate(() => document.activeElement === window.__pageOneEditor!.view.dom);

export const hints = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-testid="key-hints"] .key-hint')].map((s) => (s.textContent ?? '').trim()).join(', '));
