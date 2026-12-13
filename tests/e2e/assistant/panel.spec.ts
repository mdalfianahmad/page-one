import { expect, test } from '@playwright/test';
import { call, openLate, openPanel, panel } from './support';

test('US-105-AC6: at 1024×640 the panel opens from the View menu, takes focus, every control is reachable by Tab with visible focus, no horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openLate(page);
  await openPanel(page);
  await panel(page).getByRole('switch', { name: 'Allow AI assistants' }).click();
  await expect(panel(page).getByTestId('assistant-state')).toHaveText('Listening');
  await call(page, 'suggest_beat', { title: 'Because of that' });
  await call(page, 'suggest_beat', { title: 'Until finally', description: 'The bag is opened.' });
  await expect(panel(page).getByRole('article')).toHaveCount(2);

  // Walk the panel by keyboard from its Close button (Tab and back, so the browser shows keyboard focus).
  await panel(page).getByRole('button', { name: 'Close' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  const expected = await panel(page).evaluate((p) =>
    [...p.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, [role="switch"]')].map((e) => e.getAttribute('aria-label') ?? e.textContent ?? ''),
  );
  const reached: string[] = [];
  for (let i = 0; i < expected.length; i++) {
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        inPanel: !!el.closest('.assistant-panel'),
        name: el.getAttribute('aria-label') ?? el.textContent ?? '',
        outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2,
        left: r.left,
        right: r.right,
      };
    });
    expect(info.inPanel).toBe(true);
    expect(info.outline).toBe(true);
    expect(info.left).toBeGreaterThanOrEqual(0);
    expect(info.right).toBeLessThanOrEqual(1024);
    reached.push(info.name);
    await page.keyboard.press('Tab');
  }
  expect(reached).toEqual(expected);
  expect(expected.length).toBeGreaterThanOrEqual(10);

  const sizes = await page.evaluate(() => {
    const p = document.querySelector('.assistant-panel')!;
    return { doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth], panel: [p.scrollWidth, p.clientWidth], left: p.scrollLeft };
  });
  expect(sizes.doc[0]).toBeLessThanOrEqual(sizes.doc[1]!);
  expect(sizes.panel[0]).toBeLessThanOrEqual(sizes.panel[1]!);
  expect(sizes.left).toBe(0);
  expect(await page.locator('dialog, [aria-modal], [role="dialog"], [role="alertdialog"]').count()).toBe(0);
});

test('US-105-AC6: the panel never takes focus when a suggestion arrives; typing continues in the editor; Review opens it', async ({ page }) => {
  await openLate(page);
  await openPanel(page);
  await panel(page).getByRole('switch', { name: 'Allow AI assistants' }).click();
  await page.locator('.script-editor > p').nth(2).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' A');
  await call(page, 'suggest_beat', { title: 'Because of that' });
  await page.keyboard.type('B');
  await expect(panel(page).getByRole('article')).toHaveCount(1);
  await expect(page.getByTestId('notice-region')).toContainText('1 suggestion from AI assistant');
  expect(await page.evaluate(() => document.activeElement === window.__pageOneEditor!.view.dom)).toBe(true);
  expect(await page.evaluate(() => window.__pageOneEditor!.view.state.selection.$head.parent.textContent.includes(' AB'))).toBe(true);

  await panel(page).getByRole('button', { name: 'Close' }).click();
  await expect(panel(page)).toHaveCount(0);
  await page.getByTestId('notice-region').getByRole('button', { name: 'Review' }).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Close' })).toBeFocused();
});

test('US-100-AC5: Copy places exactly the snippet on the clipboard in this engine and shows "Copied"', async ({ page }) => {
  await openLate(page);
  await openPanel(page);
  await panel(page).getByRole('switch', { name: 'Allow AI assistants' }).click();
  const field = panel(page).getByRole('textbox', { name: 'Claude Code command' });
  await expect(field).toHaveValue('claude mcp add page-one -- "/Applications/Page One.app/Contents/MacOS/page-one" --mcp');
  await expect(panel(page).getByRole('textbox', { name: 'Claude Desktop configuration' })).toHaveJSProperty('readOnly', true);
  await panel(page).getByRole('button', { name: 'Copy Claude Code command' }).click();
  await expect(page.getByTestId('notice-region')).toContainText('Copied');
  // Read the clipboard back by pasting into a scratch field outside the app.
  await page.evaluate(() => document.body.append(Object.assign(document.createElement('textarea'), { id: 'paste-here' })));
  await page.click('#paste-here');
  await page.keyboard.press('ControlOrMeta+V');
  expect(await page.inputValue('#paste-here')).toBe(await field.inputValue());
});

test('US-105-AC9: the SUGGESTIONS label is shown upper case with the memory sentence under it', async ({ page }) => {
  await openLate(page);
  await openPanel(page);
  const label = panel(page).getByRole('heading', { name: 'Suggestions (0)' });
  expect(await label.evaluate((e) => (e as HTMLElement).innerText)).toBe('SUGGESTIONS (0)');
  await expect(panel(page).getByText('Suggestions are kept until you quit or open another script.')).toBeVisible();
});
