// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { action, character, dialog, doc, heading, parenthetical } from '../../../src/core/model';
import { mkEditor } from './chrome-support';
import { place } from './support';

afterEach(() => document.body.replaceChildren());

test('US-022-AC1: with the cursor in Dialog the status bar reads Enter: Character, Tab: Parenthetical, Shift+Tab: Action', () => {
  const e = mkEditor(doc(character('MAYA'), dialog('Hi.')));
  place(e.view, 1);
  expect(e.hint()).toBe('Enter: Character, Tab: Parenthetical, Shift+Tab: Action');
});

test('US-022-AC2: the hint is correct directly after the selection moves to a line of another element, with no wait', () => {
  const e = mkEditor(doc(heading('INT. DINER - NIGHT'), action('Maya waits.'), character('MAYA'), parenthetical('(quietly)'), dialog('Hi.')));
  const read: string[] = [];
  for (const line of [0, 1, 2, 3, 4]) {
    place(e.view, line); // synchronous dispatch; the hint is read on the very next statement
    read.push(e.hint());
  }
  expect(read).toEqual([
    'Enter: Action, Tab: Action, Shift+Tab: Action',
    'Enter: Action, Tab: Character, Shift+Tab: Scene Heading',
    'Enter: Dialog, Tab: Action, Shift+Tab: Action',
    'Enter: Dialog, Tab: Dialog, Shift+Tab: Dialog',
    'Enter: Character, Tab: Parenthetical, Shift+Tab: Action',
  ]);
});
