import { expect, test } from '@playwright/test';
import { clickLine, cursor, editorFocused, hints, lines, load, open } from './support';

test.beforeEach(async ({ page }) => open(page));

test('US-021-AC1: clicking an element in the bar sets the line and returns focus at the same cursor position', async ({ page }) => {
  await load(page, [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'Maya wipes the counter.']]);
  await clickLine(page, 1);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  const before = { line: 1, offset: 19 };
  await expect.poll(() => cursor(page)).toEqual(before); // the editor has read the arrow keys' selection
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  expect((await lines(page))[1]![0]).toBe('character');
  expect(await editorFocused(page)).toBe(true);
  expect(await cursor(page)).toEqual(before);
  await page.keyboard.type('X');
  expect((await lines(page))[1]![1]).toBe('MAYA WIPES THE COUNXTER.');
});

test('US-021-AC2: the element bar highlights the element of the line holding the cursor', async ({ page }) => {
  await load(page, [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'Maya waits.'], ['character', 'MAYA'], ['dialog', 'Hi.']]);
  const pressed = () => page.locator('.el-button[aria-pressed="true"]').allTextContents();
  const labels = ['Scene Heading', 'Action', 'Character', 'Dialog'];
  for (let i = 0; i < labels.length; i++) {
    await clickLine(page, i);
    expect(await pressed()).toEqual([labels[i]]);
  }
});

test('US-021-AC3: with a selection across several lines, clicking an element changes all selected lines', async ({ page }) => {
  await load(page, [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'One.'], ['action', 'Two.'], ['action', 'Three.'], ['action', 'Four.']]);
  await clickLine(page, 1);
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  expect((await lines(page)).map((l) => l[0])).toEqual(['scene_heading', 'text', 'text', 'text', 'action']);
});

test.describe('at the smallest window', () => {
  test.use({ viewport: { width: 1024, height: 640 } });
  test('US-021-AC4: at 1024x640 every element button is reachable without horizontal scrolling of the window', async ({ page }) => {
    const buttons = page.locator('.el-button');
    await expect(buttons).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      const box = (await buttons.nth(i).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(1024);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
    }
    const { scrollW, clientW } = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    expect(scrollW).toBeLessThanOrEqual(clientW);
  });
});

test('US-022-AC1: with the cursor in Dialog the status bar reads Enter: Character, Tab: Parenthetical, Shift+Tab: Action', async ({ page }) => {
  await load(page, [['character', 'MAYA'], ['dialog', 'Hi.']]);
  await clickLine(page, 1);
  expect(await hints(page)).toBe('Enter: Character, Tab: Parenthetical, Shift+Tab: Action');
  await expect(page.getByTestId('key-hints')).toBeVisible();
});

test('US-022-AC2: the hint is correct directly after the selection moves to another element, with no wait', async ({ page }) => {
  await load(page, [['scene_heading', 'INT. DINER - NIGHT'], ['action', 'Maya waits.'], ['character', 'MAYA'], ['dialog', 'Hi.']]);
  // Move the selection and read the status bar in the same synchronous script: no wait, no retry.
  const read = await page.evaluate(() => {
    const view = window.__pageOneEditor!.view;
    const out: string[] = [];
    let pos = 0;
    view.state.doc.forEach((node) => {
      const Sel = view.state.selection.constructor as unknown as { create(d: unknown, p: number): never };
      view.dispatch(view.state.tr.setSelection(Sel.create(view.state.doc, pos + 1)));
      out.push([...document.querySelectorAll('[data-testid="key-hints"] .key-hint')].map((s) => (s.textContent ?? '').trim()).join(', '));
      pos += node.nodeSize;
    });
    return out;
  });
  expect(read).toEqual([
    'Enter: Action, Tab: Action, Shift+Tab: Action',
    'Enter: Action, Tab: Character, Shift+Tab: Scene Heading',
    'Enter: Dialog, Tab: Action, Shift+Tab: Action',
    'Enter: Character, Tab: Parenthetical, Shift+Tab: Action',
  ]);
});
