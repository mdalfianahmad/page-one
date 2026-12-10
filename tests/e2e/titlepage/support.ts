import { expect, type Page } from '@playwright/test';
import { open } from '../editor/support';

// The Title Page view on the production build (fake drivers): a script on the fake disk is opened
// through File > Open, and the fake clock is run so that saves land.

interface FakeHooks {
  fs: { putScript(path: string, text: string): void; textOf(path: string): string | null };
  dialog: { answers: string[] };
  clock: { advance(ms: number): void };
}

export const PATH = '/scripts/Title.fountain';
export const BODY = 'INT. DINER - NIGHT\n\nMaya waits.\n';

/** Launches, then opens `text` as a script through File > Open, and shows the Title Page view. */
export async function openTitle(page: Page, text: string, path = PATH): Promise<void> {
  await open(page);
  await page.evaluate(({ path, text }) => {
    const p = window.__pageOne!.ctx.platform as unknown as FakeHooks;
    p.fs.putScript(path, text);
    p.dialog.answers.push(path);
  }, { path, text });
  await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: 'File' }).click();
  await page.getByRole('button', { name: 'Open…' }).click();
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Title Page' }).click();
  await expect(form(page)).toBeVisible();
  // The form's first render has every field disabled and empty; the script is loaded into the view in
  // the render after it. A focus() in between lands on a disabled field and the keys are lost, so wait
  // until the fields are enabled (the script is in the view) before any test touches them.
  await expect(form(page).locator('input, textarea')).toHaveCount(6);
  await expect(form(page).locator(':disabled')).toHaveCount(0);
}

export const form = (page: Page) => page.getByRole('form', { name: 'Title page details' });
export const field = (page: Page, label: string) => form(page).getByLabel(label, { exact: true });
export const preview = (page: Page) => page.getByRole('region', { name: 'Title page preview' });

/** Runs the fake clock past the save debounce, then returns the file's text. */
export async function savedText(page: Page, path = PATH): Promise<string> {
  return page.evaluate(async (path) => {
    const p = window.__pageOne!.ctx.platform as unknown as FakeHooks;
    const tick = () => new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 3; i++) {
      p.clock.advance(1000);
      for (let j = 0; j < 10; j++) await tick();
    }
    return p.fs.textOf(path) ?? '';
  }, path);
}
