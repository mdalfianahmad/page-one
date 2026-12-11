import { expect, test } from '@playwright/test';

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

test('UI: a new script created from the Outline empty state shows its beats in the Outline', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
  await page.evaluate(() => {
    (window.__pageOne!.ctx.platform.dialog as unknown as { answers: string[] }).answers.push('/scripts/Spine.fountain');
  });
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  const start = page.getByRole('region', { name: 'Start' });
  await start.getByRole('button', { name: 'New script' }).click();
  await start.getByRole('radio', { name: 'Story Spine' }).check();
  await start.getByRole('button', { name: 'Choose name and folder' }).click();
  await expect(page.getByRole('region', { name: 'Outline' }).locator('.outline-row[data-beat]')).toHaveCount(7);
});

test('US-010-AC1: Mod+N from the Script view of an open script shows New script, and creating one opens it', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__pageOne);
  await page.evaluate(() => {
    (window.__pageOne!.ctx.platform.dialog as unknown as { answers: string[] }).answers.push('/scripts/First.fountain', '/scripts/Second.fountain');
  });
  const start = page.getByRole('region', { name: 'Start' });
  await start.getByRole('button', { name: 'New script' }).click();
  await start.getByRole('button', { name: 'Choose name and folder' }).click();
  await expect(page.locator('.script-editor')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+n');
  const panel = page.getByRole('region', { name: 'New script' });
  await expect(panel.getByRole('radio', { name: 'Free' })).toBeFocused();
  await panel.getByRole('radio', { name: 'Story Spine' }).check();
  await panel.getByRole('button', { name: 'Choose name and folder' }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Outline' }).click();
  await expect(page.locator('.outline-row[data-beat]')).toHaveCount(7);
});
