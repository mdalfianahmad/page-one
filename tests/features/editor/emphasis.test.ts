// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { read, write } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { layout } from '../../../src/core/layout';
import { toEditorDoc } from '../../../src/features/editor/mapping';
import { click, mkEditor } from './chrome-support';
import { elements, mkView, model, press, selectText } from './support';

afterEach(() => document.body.replaceChildren());

const marksOf = (d: Doc) => elements(d)[0]!.spans;

test('US-026-AC1: bold, italic, and underline apply to the selection from the toolbar and from Ctrl/Cmd+B, I, U', () => {
  const e = mkEditor(null);
  const v = e.view;
  v.dispatch(v.state.tr.insertText('one two three four', 1));
  selectText(v, 0, 0, 3);
  click(e.button('Bold'));
  selectText(v, 0, 4, 7);
  click(e.button('Italic'));
  selectText(v, 0, 8, 13);
  click(e.button('Underline'));
  expect(marksOf(model(v))).toEqual([
    { text: 'ONE', bold: true }, { text: ' ' }, { text: 'TWO', italic: true }, { text: ' ' }, { text: 'THREE', underline: true }, { text: ' FOUR' },
  ]);
  const k = mkView([['action', 'one two three four']]);
  selectText(k, 0, 0, 3);
  expect(press(k, 'b', { mod: true })).toBe(true);
  selectText(k, 0, 4, 7);
  press(k, 'i', { mod: true });
  selectText(k, 0, 8, 13);
  press(k, 'u', { mod: true });
  expect(marksOf(model(k))).toEqual([
    { text: 'one', bold: true }, { text: ' ' }, { text: 'two', italic: true }, { text: ' ' }, { text: 'three', underline: true }, { text: ' four' },
  ]);
});

test('US-026-AC2: saved text uses **, *, and _ and reopens with the same emphasis', () => {
  const v = mkView([['action', 'one two three four']]);
  selectText(v, 0, 0, 3);
  press(v, 'b', { mod: true });
  selectText(v, 0, 4, 7);
  press(v, 'i', { mod: true });
  selectText(v, 0, 8, 13);
  press(v, 'u', { mod: true });
  const saved = model(v);
  const file = write(saved);
  expect(file).toBe('**one** *two* _three_ four\n');
  const reopened = read(file);
  if (isEncodingError(reopened)) throw new Error('read');
  const again = mkView(reopened);
  expect(again.state.doc.eq(toEditorDoc(reopened))).toBe(true);
  expect(marksOf(model(again))).toEqual(marksOf(saved));
});

test('US-026-AC3: emphasis markers do not count toward characters per line in layout', () => {
  // 60 characters of action fill one line exactly; emphasis must not push any of them to a second line.
  const words = 'abcdefghi '.repeat(6).trimEnd() + 'X'; // 60 characters
  const v = mkView([['action', words]]);
  selectText(v, 0, 0, 9);
  press(v, 'b', { mod: true });
  selectText(v, 0, 10, 19);
  press(v, 'i', { mod: true });
  selectText(v, 0, 20, 29);
  press(v, 'u', { mod: true });
  const d = model(v);
  expect(write(d).split('\n')[0]!.length).toBeGreaterThan(60); // the markers are in the file
  const body = layout(d, { paper: 'letter' }).pages[0]!.lines.filter((l) => l.kind === 'action');
  expect(body.map((l) => l.text)).toEqual([words]);
});
