// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { action, character, dialog, doc, heading } from '../../../src/core/model';
import { click, mkEditor } from './chrome-support';
import { cursor, lines, place, selectLines } from './support';

afterEach(() => document.body.replaceChildren());

test('US-021-AC1: clicking an element sets the current line and returns focus to the editor at the same cursor position', () => {
  const e = mkEditor(doc(heading('INT. DINER - NIGHT'), action('Maya wipes the counter.')));
  e.view.focus();
  place(e.view, 1, 4);
  click(e.button('Character'));
  expect(lines(e.view)[1]![0]).toBe('character');
  expect(document.activeElement).toBe(e.view.dom);
  expect(cursor(e.view)).toEqual({ line: 1, offset: 4 });
});

test('US-021-AC2: the element bar highlights the element of the line holding the cursor', () => {
  const e = mkEditor(doc(heading('INT. DINER - NIGHT'), action('Maya waits.'), character('MAYA'), dialog('Hi.')));
  const seen: (string | null)[][] = [];
  for (const line of [0, 1, 2, 3]) {
    place(e.view, line, 1);
    seen.push(e.pressed());
  }
  expect(seen).toEqual([['Scene Heading'], ['Action'], ['Character'], ['Dialog']]);
  click(e.button('Shot'));
  expect(e.pressed()).toEqual(['Shot']);
});

test('US-021-AC3: with a selection across several lines, all selected lines change', () => {
  const e = mkEditor(doc(heading('INT. DINER - NIGHT'), action('One.'), action('Two.'), action('Three.'), action('Four.')));
  selectLines(e.view, 1, 3);
  click(e.button('Text'));
  expect(lines(e.view).map((l) => l[0])).toEqual(['scene_heading', 'text', 'text', 'text', 'action']);
});
