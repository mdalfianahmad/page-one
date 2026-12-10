// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { fixtureText } from '../../support/fixtures';
import { editor, openScript, placeAtStart, press } from '../autocomplete/support';

afterEach(cleanup);

const late = fixtureText('late-shift.fountain');

const bar = () => screen.getByRole('search', { name: 'Find in script' });
const status = () => within(bar()).getByRole('status').textContent;
const highlights = () => [...document.querySelectorAll('.script-editor .find-match')].map((e) => e.textContent);
const current = () => [...document.querySelectorAll('.script-editor .find-current')].map((e) => e.textContent);
const selection = () => {
  const s = editor().view.state.selection;
  return { from: s.from, to: s.to, text: editor().view.state.doc.textBetween(s.from, s.to) };
};

async function openFind() {
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Find' })));
}
async function search(q: string) {
  await act(async () => fireEvent.change(within(bar()).getByRole('textbox', { name: 'Find text' }), { target: { value: q } }));
}
async function click(name: string) {
  await act(async () => fireEvent.click(within(bar()).getByRole('button', { name })));
}
async function key(k: string, shift = false) {
  await act(async () => fireEvent.keyDown(within(bar()).getByRole('textbox', { name: 'Find text' }), { key: k, shiftKey: shift }));
}

/** Independent count: occurrences of `word` in the script's lines, ignoring case. */
function occurrences(word: string): number {
  let n = 0;
  editor().view.state.doc.forEach((line) => {
    n += line.textContent.toLowerCase().split(word.toLowerCase()).length - 1;
  });
  return n;
}

test('US-029-AC1: find highlights all matches, shows "n of m", and moves with next and previous', async () => {
  await openScript(late);
  placeAtStart(0);
  await openFind();
  await search('maya');
  const m = occurrences('maya');
  expect(m).toBeGreaterThan(5);
  expect(highlights()).toHaveLength(m);
  expect(highlights().every((t) => t?.toLowerCase() === 'maya')).toBe(true);
  expect(status()).toBe(`1 of ${m}`);
  const first = selection();
  expect(first.text.toLowerCase()).toBe('maya');
  expect(current()).toHaveLength(1);

  await click('Next match');
  expect(status()).toBe(`2 of ${m}`);
  const second = selection();
  expect(second.text.toLowerCase()).toBe('maya');
  expect(second.from).toBeGreaterThan(first.from);

  await click('Previous match');
  expect(status()).toBe(`1 of ${m}`);
  expect(selection()).toEqual(first);

  await click('Previous match'); // wraps to the last match
  expect(status()).toBe(`${m} of ${m}`);
  expect(selection().from).toBeGreaterThan(second.from);

  // Keys in the find field: Enter is next, Shift+Enter is previous.
  await key('Enter');
  expect(status()).toBe(`1 of ${m}`);
  await key('Enter', true);
  expect(status()).toBe(`${m} of ${m}`);
});

test('US-029-AC1: Ctrl/Cmd+F in the script opens find', async () => {
  await openScript(late);
  expect(screen.queryByRole('search', { name: 'Find in script' })).toBeNull();
  expect(await press('f', { mod: true })).toBe(true);
  expect(bar()).toBeTruthy();
});

test('US-029-AC2: search ignores case and ignores emphasis markers', async () => {
  await openScript('INT. HOUSE - DAY\n\nShe opens the **bag**. The Bag is _empty_.\n');
  placeAtStart(0);
  await openFind();
  await search('THE BAG');
  expect(highlights()).toEqual(['the ', 'bag', 'The Bag']); // the first match crosses the bold boundary: two pieces
  expect(status()).toBe('1 of 2');
  await search('**bag**');
  expect(status()).toBe('1 of 2');
  await search('is empty');
  expect(status()).toBe('1 of 1');
  expect(selection().text).toBe('is empty');
});

test('US-029-AC3: no match shows "No results" and moves nothing', async () => {
  await openScript(late);
  placeAtStart(3);
  const before = selection();
  await openFind();
  await search('zebra');
  expect(status()).toBe('No results');
  expect(highlights()).toEqual([]);
  expect(selection()).toEqual(before);
  await click('Next match');
  await click('Previous match');
  expect(status()).toBe('No results');
  expect(selection()).toEqual(before);
});
