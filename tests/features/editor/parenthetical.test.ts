// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { cursor, lines, mkView, press, typeText } from './support';

afterEach(() => document.body.replaceChildren());

test('US-024-AC1: "(" as the first character of an empty Dialog line makes a Parenthetical "()" with the cursor inside', () => {
  const v = mkView([['character', 'MAYA']], { line: 0 });
  press(v, 'Enter'); // Character -> new Dialog line
  typeText(v, '(');
  expect(lines(v)).toEqual([['character', 'MAYA'], ['parenthetical', '()']]);
  expect(cursor(v)).toEqual({ line: 1, offset: 1 });
  typeText(v, 'quietly');
  expect(lines(v)[1]).toEqual(['parenthetical', '(quietly)']);
});

test('US-024-AC2: "(" anywhere else in Dialog inserts a plain "("', () => {
  const v = mkView([['dialog', 'I said']], { line: 0 });
  typeText(v, ' (twice');
  expect(lines(v)).toEqual([['dialog', 'I said (twice']]);
  const w = mkView([['dialog', 'no']], { line: 0, offset: 0 });
  typeText(w, '(');
  expect(lines(w)).toEqual([['dialog', '(no']]);
});

test('US-024-AC3: Backspace on an empty "()" Parenthetical returns the line to an empty Dialog', () => {
  const v = mkView([['character', 'MAYA'], ['dialog', '']], { line: 1 });
  typeText(v, '(');
  expect(lines(v)[1]).toEqual(['parenthetical', '()']);
  expect(press(v, 'Backspace')).toBe(true);
  expect(lines(v)).toEqual([['character', 'MAYA'], ['dialog', '']]);
  expect(cursor(v)).toEqual({ line: 1, offset: 0 });
});
