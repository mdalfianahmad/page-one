import { expect, test } from '@playwright/test';
import { clickLine, cursor, editorFocused, lines, load, open } from './support';

test.beforeEach(async ({ page }) => open(page));

// The PRD transition table, written out independently of the app's data file.
const PRD: Record<string, [string, string, string, string]> = {
  scene_heading: ['action', 'action', 'action', 'action'],
  action: ['action', 'scene_heading', 'character', 'scene_heading'],
  character: ['dialog', 'action', 'action', 'action'],
  dialog: ['character', 'action', 'parenthetical', 'action'],
  parenthetical: ['dialog', 'dialog', 'dialog', 'dialog'],
  transition: ['scene_heading', 'action', 'action', 'action'],
  shot: ['action', 'action', 'action', 'action'],
  text: ['text', 'text', 'action', 'action'],
};

for (const [type, [enter, enterEmpty, tab, shiftTab]] of Object.entries(PRD)) {
  const sample = type === 'parenthetical' ? '(quietly)' : 'SOME TEXT';
  test(`US-020-AC4: ${type} + Enter -> new ${enter} line`, async ({ page }) => {
    await load(page, [[type, sample]]);
    await clickLine(page, 0);
    await page.keyboard.press('Enter');
    expect(await lines(page)).toEqual([[type, sample], [enter, '']]);
    expect(await cursor(page)).toEqual({ line: 1, offset: 0 });
  });
  test(`US-020-AC4: ${type} + Enter on an empty line -> ${enterEmpty}`, async ({ page }) => {
    await load(page, [[type, '']]);
    await clickLine(page, 0);
    await page.keyboard.press('Enter');
    expect(await lines(page)).toEqual([[enterEmpty, '']]);
  });
  test(`US-020-AC4: ${type} + Tab -> ${tab}`, async ({ page }) => {
    await load(page, [[type, sample]]);
    await clickLine(page, 0);
    await page.keyboard.press('Tab');
    expect(await lines(page)).toEqual([[tab, sample]]);
  });
  test(`US-020-AC4: ${type} + Shift+Tab -> ${shiftTab}`, async ({ page }) => {
    await load(page, [[type, sample]]);
    await clickLine(page, 0);
    await page.keyboard.press('Shift+Tab');
    expect(await lines(page)).toEqual([[shiftTab, sample]]);
  });
}

test('US-020-AC2: Tab and Shift+Tab never insert a tab character and never move focus out of the editor', async ({ page }) => {
  await load(page, [['dialog', 'Hello'], ['action', 'Done.']]);
  await clickLine(page, 0);
  for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    expect(await editorFocused(page)).toBe(true);
  }
  const text = await page.evaluate(() => window.__pageOneEditor!.view.state.doc.textContent);
  expect(text).not.toContain('\t');
  expect(text.toLowerCase()).toBe('hellodone.'); // the last Tab made the line a Character (upper case)
});

test('US-020-AC3: Tab on a line with text changes its element and keeps its text and cursor position', async ({ page }) => {
  await load(page, [['dialog', 'Hello there']]);
  await clickLine(page, 0);
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => cursor(page)).toEqual({ line: 0, offset: 5 });
  await page.keyboard.press('Tab');
  expect(await lines(page)).toEqual([['parenthetical', 'Hello there']]);
  expect(await cursor(page)).toEqual({ line: 0, offset: 5 });
  await page.keyboard.type('!');
  expect(await lines(page)).toEqual([['parenthetical', 'Hello! there']]);
});

test('US-024-AC1: typing "(" on an empty Dialog line makes "()" Parenthetical with the cursor inside', async ({ page }) => {
  await load(page, [['character', 'MAYA']]);
  await clickLine(page, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.type('(quietly');
  expect(await lines(page)).toEqual([['character', 'MAYA'], ['parenthetical', '(quietly)']]);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  expect((await lines(page))[2]).toEqual(['dialog', '']);
});

test('US-024-AC3: Backspace on an empty "()" Parenthetical returns the line to an empty Dialog', async ({ page }) => {
  await load(page, [['character', 'MAYA'], ['dialog', '']]);
  await clickLine(page, 1);
  await page.keyboard.type('(');
  await page.keyboard.press('Backspace');
  expect(await lines(page)).toEqual([['character', 'MAYA'], ['dialog', '']]);
  expect(await cursor(page)).toEqual({ line: 1, offset: 0 });
});

test('US-023-AC1: text typed in a Character line is stored in upper case', async ({ page }) => {
  await load(page, [['action', 'Maya enters.']]);
  await clickLine(page, 0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); // empty Action -> Character
  await page.keyboard.type('maya');
  expect((await lines(page))[1]).toEqual(['character', 'MAYA']);
});

test('US-023-AC4: text read from a file is shown in upper case in these elements but stored unchanged until edited', async ({ page }) => {
  await load(page, [['scene_heading', 'int. diner - night'], ['character', 'maya'], ['action', 'She waits.']]);
  const shown = await page.locator('.script-editor > p').evaluateAll((ps) => ps.map((p) => (p as HTMLElement).innerText));
  expect(shown).toEqual(['INT. DINER - NIGHT', 'MAYA', 'She waits.']);
  expect((await lines(page)).slice(0, 2)).toEqual([['scene_heading', 'int. diner - night'], ['character', 'maya']]);
  await clickLine(page, 2);
  await page.keyboard.type(' Still.');
  expect((await lines(page)).slice(0, 2)).toEqual([['scene_heading', 'int. diner - night'], ['character', 'maya']]);
});

test('US-026-AC1: Ctrl/Cmd+B, I, U apply emphasis to the selection', async ({ page }) => {
  await load(page, [['action', 'one two']]);
  await clickLine(page, 0);
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  for (const k of ['b', 'i', 'u']) await page.keyboard.press(`ControlOrMeta+${k}`);
  const spans = await page.evaluate(() => window.__pageOneEditor!.model().blocks.map((b) => (b as { spans: unknown }).spans));
  expect(spans).toEqual([[{ text: 'one ' }, { text: 'two', bold: true, italic: true, underline: true }]]);
  await expect(page.locator('.script-editor strong em u, .script-editor strong u em, .script-editor em strong u')).toHaveCount(1);
});

test('US-027-AC1: undo and redo from the keyboard step through typing and an element change', async ({ page }) => {
  await load(page, [['action', '']]);
  await clickLine(page, 0);
  await page.keyboard.type('Maya');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await lines(page)).toEqual([['action', 'Maya']]);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await lines(page)).toEqual([['action', '']]);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await lines(page)).toEqual([['character', 'MAYA']]);
});
