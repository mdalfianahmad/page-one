import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type {} from '../../../src/app/boot'; // declares window.__pageOne
import { open } from '../editor/support';

// The AI assistant panel on the production build with the fake drivers. The fake assistant driver plays a
// connected assistant; the real native channel is not exercised here.

export const LATE = readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8');
export const PATH = '/scripts/late-shift.fountain';

interface FakeHooks {
  fs: { putScript(path: string, text: string): void };
  dialog: { answers: string[] };
}

/** Launches, opens late-shift.fountain through File > Open, and shows the Script view. */
export async function openLate(page: Page): Promise<void> {
  await open(page);
  await page.evaluate(({ path, text }) => {
    const p = window.__pageOne!.ctx.platform as unknown as FakeHooks;
    p.fs.putScript(path, text);
    p.dialog.answers.push(path);
  }, { path: PATH, text: LATE });
  await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open…' }).click();
  await page.waitForFunction(() => (window.__pageOneEditor?.view.state.doc.textContent ?? '').includes('LAUNDROMAT'));
}

export const panel = (page: Page) => page.getByRole('region', { name: 'AI assistant' });

/** View > AI assistant. */
export async function openPanel(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: 'View' }).click();
  await page.getByRole('button', { name: 'AI assistant' }).click();
  await expect(panel(page)).toBeVisible();
}

/** One tool call from the fake connected assistant; returns the outcome. */
export function call(page: Page, tool: string, args: Record<string, unknown> = {}) {
  return page.evaluate(
    ([tool, args]) => (window.__pageOne!.ctx.platform.assistant as unknown as { call(t: string, a: unknown): Promise<unknown> }).call(tool, args),
    [tool, args] as const,
  ) as Promise<{ ok?: Record<string, unknown>; error?: { code: string } }>;
}

/** The open script as Fountain, unsaved edits included (the assistant's read_script). */
export async function scriptText(page: Page): Promise<string> {
  return (await call(page, 'read_script')).ok!.text as string;
}
