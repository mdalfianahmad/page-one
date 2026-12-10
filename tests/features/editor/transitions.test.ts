// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { ELEMENT_TYPES, type ElementType } from '../../../src/core/model';
import { cursor, lines, mkView, press } from './support';

afterEach(() => document.body.replaceChildren());

// The PRD table, written out independently of the app's data file.
const PRD: Record<ElementType, [ElementType, ElementType, ElementType, ElementType]> = {
  scene_heading: ['action', 'action', 'action', 'action'],
  action: ['action', 'scene_heading', 'character', 'scene_heading'],
  character: ['dialog', 'action', 'action', 'action'],
  dialog: ['character', 'action', 'parenthetical', 'action'],
  parenthetical: ['dialog', 'dialog', 'dialog', 'dialog'],
  transition: ['scene_heading', 'action', 'action', 'action'],
  shot: ['action', 'action', 'action', 'action'],
  text: ['text', 'text', 'action', 'action'],
};

describe('US-020-AC1: the 32 transitions of the film table', () => {
  for (const type of ELEMENT_TYPES) {
    const [enter, enterEmpty, tab, shiftTab] = PRD[type];
    const sample = type === 'parenthetical' ? '(quietly)' : 'SOME TEXT';
    test(`US-020-AC1: ${type} + Enter -> new ${enter} line`, () => {
      const v = mkView([[type, sample]], { line: 0 });
      expect(press(v, 'Enter')).toBe(true);
      expect(lines(v)).toEqual([[type, sample], [enter, '']]);
      expect(cursor(v)).toEqual({ line: 1, offset: 0 });
    });
    test(`US-020-AC1: ${type} + Enter on an empty line -> ${enterEmpty}`, () => {
      const v = mkView([[type, '']], { line: 0 });
      expect(press(v, 'Enter')).toBe(true);
      expect(lines(v)).toEqual([[enterEmpty, '']]);
    });
    test(`US-020-AC1: ${type} + Tab -> ${tab}`, () => {
      const v = mkView([[type, sample]], { line: 0 });
      expect(press(v, 'Tab')).toBe(true);
      expect(lines(v)).toEqual([[tab, sample]]);
    });
    test(`US-020-AC1: ${type} + Shift+Tab -> ${shiftTab}`, () => {
      const v = mkView([[type, sample]], { line: 0 });
      expect(press(v, 'Tab', { shift: true })).toBe(true);
      expect(lines(v)).toEqual([[shiftTab, sample]]);
    });
  }
});

test('US-020-AC2: Tab and Shift+Tab are handled by the editor (default prevented), insert no tab, and keep focus', () => {
  const v = mkView([['dialog', 'Hi'], ['action', 'Done.']], { line: 0 });
  v.focus();
  for (const shiftKey of [false, true, false]) {
    const ev = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
    v.dom.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(v.dom);
  }
  expect(v.state.doc.textContent).not.toContain('\t');
  // A selection with no element line under it is still handled, never passed to the browser.
  expect(press(v, 'Tab')).toBe(true);
});

test('US-020-AC3: Tab on a line with text changes its element and keeps its text and cursor position', () => {
  const v = mkView([['action', 'Maya runs.'], ['dialog', 'Hello there']], { line: 1, offset: 5 });
  press(v, 'Tab');
  expect(lines(v)[1]).toEqual(['parenthetical', 'Hello there']);
  expect(cursor(v)).toEqual({ line: 1, offset: 5 });
  press(v, 'Tab', { shift: true });
  expect(lines(v)[1]).toEqual(['dialog', 'Hello there']);
  expect(cursor(v)).toEqual({ line: 1, offset: 5 });
});
