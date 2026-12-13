import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import type { Doc } from '../../../src/core/model';
import { cursor, lines, open } from './support';

// Owner decision (UI): beats stay in the document and the file, but the Script canvas does not show them.
// Real engines: the hidden beat takes no space, the caret moves past it, and page breaks still come from
// src/core/layout. The navigator's group headings read "Beat: <title>".

const late = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8')) as Doc;

async function openLate(page: Page) {
  await open(page);
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), late as unknown);
  await expect(page.locator('[data-scene]')).toHaveCount(6);
}

const beatCount = (page: Page) =>
  page.evaluate(() => {
    let n = 0;
    window.__pageOneEditor!.view.state.doc.forEach((node) => {
      if (node.type.name === 'opaque' && (node.attrs.block as { kind: string }).kind === 'beat') n++;
    });
    return n;
  });

test('UI: beat labels are not shown on the Script canvas and take no space', async ({ page }) => {
  await openLate(page);
  expect(await beatCount(page)).toBe(7);
  const beats = page.locator('.script-editor [data-opaque="beat"]');
  await expect(beats).toHaveCount(7);
  for (let i = 0; i < 7; i++) {
    await expect(beats.nth(i)).toBeHidden();
    expect(await beats.nth(i).evaluate((e) => e.getBoundingClientRect().height)).toBe(0);
  }
  const text = await page.locator('.script-editor').innerText();
  for (const b of late.blocks) if (b.kind === 'beat') expect(text).not.toContain(b.title);
});

test('UI: page breaks on the canvas still match src/core/layout with beats hidden', async ({ page }) => {
  await openLate(page);
  const want = layout(late, { paper: 'letter' }).pages.slice(1).map((p) => String(p.number));
  const got = await page.locator('.script-editor .page-break').evaluateAll((ms) => ms.map((m) => (m as HTMLElement).dataset.page));
  expect(got).toEqual(want);
});

test('UI: arrow keys move the caret past hidden beats, and typing never lands in one', async ({ page }) => {
  await openLate(page);
  const before = await lines(page);
  const cut = before.findIndex(([t, x]) => t === 'transition' && x === 'CUT TO:');
  const ext = before.findIndex(([t, x]) => t === 'scene_heading' && x === 'EXT. LAUNDROMAT - CONTINUOUS');
  expect(ext).toBe(cut + 3); // two beats ("Every day", "Until one day") sit between them
  await page.locator('.script-editor > p', { hasText: /^CUT TO:$/ }).first().click();
  await page.keyboard.press('End');
  await expect.poll(() => cursor(page)).toEqual({ line: cut, offset: 7 });
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await cursor(page)).line).toBe(ext);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await cursor(page)).line).toBe(cut);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => cursor(page)).toEqual({ line: ext, offset: 0 });
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => cursor(page)).toEqual({ line: cut, offset: 7 });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('X');
  const after = await lines(page);
  expect(after[ext]).toEqual(['scene_heading', 'XEXT. LAUNDROMAT - CONTINUOUS']);
  expect(after.slice(cut, ext)).toEqual(before.slice(cut, ext));
  expect(await beatCount(page)).toBe(7);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await lines(page))[ext]).toEqual(['scene_heading', 'EXT. LAUNDROMAT - CONTINUOUS']);
  expect(await beatCount(page)).toBe(7);
});

test('UI: Find skips hidden beats and still finds script text', async ({ page }) => {
  await openLate(page);
  await page.locator('.script-editor > p').first().click();
  await page.keyboard.press('ControlOrMeta+f');
  const field = page.getByRole('textbox', { name: 'Find text' });
  const status = page.getByRole('search', { name: 'Find in script' }).getByRole('status');
  await field.fill('Once upon a time');
  await expect(status).toHaveText('No results');
  await field.fill('DRYER');
  await expect(page.locator('.script-editor .find-match')).toHaveCount(2);
  await expect(status).toHaveText('1 of 2');
});

test('US-031-AC1: navigator beat headings read "Beat: <title>" as written', async ({ page }) => {
  await openLate(page);
  const titles = page.locator('#scene-navigator .nav-beat-title');
  await expect(titles).toHaveCount(7);
  await expect(titles.first()).toHaveText('Beat: Once upon a time');
  expect(await titles.first().innerText()).toBe('Beat: Once upon a time');
});

const beatIds = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    window.__pageOneEditor!.view.state.doc.forEach((node) => {
      const b = node.attrs.block as { kind: string; id: string } | null;
      if (node.type.name === 'opaque' && b?.kind === 'beat') out.push(b.id);
    });
    return out;
  });

for (const heading of ['INT. LAUNDROMAT - NIGHT', 'EXT. LAUNDROMAT - CONTINUOUS']) {
  test(`UI: Shift+Left from the start of "${heading}", then Backspace or typing, keeps the hidden beat`, async ({ page }) => {
    await openLate(page);
    const ids = await beatIds(page);
    expect(ids).toHaveLength(7);
    const line = page.locator('.script-editor > p', { hasText: new RegExp(`^${heading}$`) }).first();
    for (const finish of ['Backspace', 'Delete', 'type'] as const) {
      await line.click();
      await page.keyboard.press('Home');
      await page.keyboard.press('Shift+ArrowLeft');
      if (finish === 'type') await page.keyboard.type('Q');
      else await page.keyboard.press(finish);
      await expect.poll(() => beatIds(page)).toEqual(ids);
      if (finish === 'type') await page.keyboard.press('ControlOrMeta+z');
    }
  });
}

test('UI: a mouse-drag-sized selection across hidden beats, deleted or cut, keeps them; the text either side goes', async ({ page }) => {
  await openLate(page);
  const ids = await beatIds(page);
  const cutLine = page.locator('.script-editor > p', { hasText: /^CUT TO:$/ }).first();
  await cutLine.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Backspace');
  await expect.poll(() => beatIds(page)).toEqual(ids);
  await page.keyboard.press('ControlOrMeta+z');
  await cutLine.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('ControlOrMeta+x');
  await expect.poll(() => beatIds(page)).toEqual(ids);
});

test('US-031-AC1: the "Unassigned" navigator heading stays upper case; beat headings keep their case', async ({ page }) => {
  await open(page);
  const first = late.blocks.findIndex((b) => b.kind === 'beat');
  const doc = { ...late, blocks: late.blocks.filter((_, i) => i !== first) };
  await page.evaluate((d) => window.__pageOneEditor!.load(d as never), doc as unknown);
  const titles = page.locator('#scene-navigator .nav-beat-title');
  await expect(titles).toHaveCount(7);
  expect(await titles.first().innerText()).toBe('UNASSIGNED');
  expect(await titles.nth(1).innerText()).toBe('Beat: Every day');
});
