import { expect, test } from '@playwright/test';
import { open } from '../editor/support';

test('US-092-AC4: in a real engine, a click outside an open menu closes it and still places the cursor in the script', async ({ page }) => {
  await open(page);
  const menus = page.getByRole('navigation', { name: 'Menus' });
  await menus.getByRole('button', { name: 'File' }).click();
  await expect(page.locator('#menu-file')).toBeVisible();
  await page.locator('.script-editor').click();
  await expect(page.locator('#menu-file')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.classList.contains('script-editor'))).toBe(true);
  await menus.getByRole('button', { name: 'Help' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu-help')).toHaveCount(0);
  await expect(menus.getByRole('button', { name: 'Help' })).toBeFocused();
});
