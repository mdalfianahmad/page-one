import { expect, test, type Page } from '@playwright/test';
import type {} from '../../../src/views/script/index'; // declares window.__pageOneEditor

// The views in the switcher before any script is open, on the production build (fake drivers).

for (const name of ['Script', 'Outline', 'Title Page']) {
  test(`UI: with no script open, the ${name} view shows "No script open" with New script and Open`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name }).click();
    await expect(page.getByRole('heading', { name: 'No script open' })).toBeVisible();
    const start = page.getByRole('region', { name: 'Start' });
    await expect(start.getByRole('button', { name: 'New script' })).toBeVisible();
    await expect(start.getByRole('button', { name: 'Open' })).toBeVisible();
    await expect(page.getByText(/Beats are the plan/)).toHaveCount(0);
  });
}

/** US-010-AC4 in the browser: the Script view is shown and its editor has focus with the cursor in an empty Scene Heading. */
async function expectScriptAtEmptyHeading(page: Page) {
  await expect(page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Script' })).toHaveAttribute('aria-pressed', 'true');
  const editor = page.getByRole('region', { name: 'Script' }).locator('.script-editor');
  await expect(editor).toBeFocused();
  const line = await page.evaluate(() => {
    const p = window.__pageOneEditor!.view.state.selection.$head.parent;
    return { type: p.attrs.type as string, text: p.textContent };
  });
  expect(line).toEqual({ type: 'scene_heading', text: '' });
}

for (const name of ['Outline', 'Title Page']) {
  test(`US-010-AC4: a new script created from the ${name} empty state opens in the Script view at an empty Scene Heading`, async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => !!window.__pageOne);
    await page.evaluate(() => {
      (window.__pageOne!.ctx.platform.dialog as unknown as { answers: string[] }).answers.push('/scripts/Spine.fountain');
    });
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name }).click();
    const start = page.getByRole('region', { name: 'Start' });
    await start.getByRole('button', { name: 'New script' }).click();
    await start.getByRole('radio', { name: 'Story Spine' }).check();
    await start.getByRole('button', { name: 'Choose name and folder' }).click();
    await expectScriptAtEmptyHeading(page);
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
    await expect(page.getByRole('region', { name: 'Outline' }).locator('.outline-row[data-beat]')).toHaveCount(7);
  });
}

test('US-010-AC1: Mod+N from the Outline of an open script shows New script, and the new script opens in the Script view', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
  await page.evaluate(() => {
    (window.__pageOne!.ctx.platform.dialog as unknown as { answers: string[] }).answers.push('/scripts/First.fountain', '/scripts/Second.fountain');
  });
  const start = page.getByRole('region', { name: 'Start' });
  await start.getByRole('button', { name: 'New script' }).click();
  await start.getByRole('button', { name: 'Choose name and folder' }).click();
  await expect(page.locator('.script-editor')).toBeVisible();
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await page.keyboard.press('ControlOrMeta+n');
  const panel = page.getByRole('region', { name: 'New script' });
  await expect(panel.getByRole('radio', { name: 'Free' })).toBeFocused();
  await panel.getByRole('radio', { name: 'Story Spine' }).check();
  await panel.getByRole('button', { name: 'Choose name and folder' }).click();
  await expect(panel).toHaveCount(0);
  await expectScriptAtEmptyHeading(page);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
});
