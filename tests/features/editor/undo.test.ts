// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { lines, mkView, place, press, selectText, typeText } from './support';

afterEach(() => document.body.replaceChildren());

test('US-027-AC1 and US-027-AC2: undo reverses typing, an element change, emphasis, and a paste in order; redo restores each', () => {
  const v = mkView([['scene_heading', 'INT. DINER - NIGHT'], ['action', '']], { line: 1 });
  const states: PMNode[] = [v.state.doc];
  typeText(v, 'Maya waits');
  states.push(v.state.doc);
  press(v, 'Tab'); // Action -> Character (element change)
  states.push(v.state.doc);
  selectText(v, 1, 0, 4);
  press(v, 'b', { mod: true }); // emphasis
  states.push(v.state.doc);
  place(v, 1);
  v.pasteText('One.\nTwo.'); // paste
  states.push(v.state.doc);
  expect(lines(v)).toEqual([['scene_heading', 'INT. DINER - NIGHT'], ['character', 'MAYA WAITS'], ['action', 'One.'], ['action', 'Two.']]);

  // US-027-AC1: each undo steps back exactly one of those changes, newest first.
  for (let i = states.length - 2; i >= 0; i--) {
    expect(press(v, 'z', { mod: true })).toBe(true);
    expect(v.state.doc.eq(states[i]!)).toBe(true);
  }
  // US-027-AC2: each redo restores the next undone step.
  for (let i = 1; i < states.length; i++) {
    expect(press(v, 'Z', { mod: true, shift: true })).toBe(true);
    expect(v.state.doc.eq(states[i]!)).toBe(true);
  }
});

test('US-027-AC1: typing right after Tab is a separate undo step from the element change', () => {
  const v = mkView([['action', 'Maya']], { line: 0 });
  press(v, 'Tab');
  typeText(v, 'X');
  press(v, 'z', { mod: true });
  expect(lines(v)).toEqual([['character', 'MAYA']]);
  press(v, 'z', { mod: true });
  expect(lines(v)).toEqual([['action', 'Maya']]);
});
