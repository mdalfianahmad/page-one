// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { copyHtml, cursor, lines, mkView, model, place, selectLines } from './support';

afterEach(() => document.body.replaceChildren());

test('US-028-AC1: copying a Character and Dialog pair and pasting elsewhere produces a Character and Dialog pair', () => {
  const v = mkView([['action', 'Intro.'], ['character', 'MAYA'], ['dialog', 'Hello.'], ['action', 'End.'], ['action', '']]);
  selectLines(v, 1, 2);
  const html = copyHtml(v);
  place(v, 4); // an empty line
  v.pasteHTML(html);
  expect(lines(v)).toEqual([
    ['action', 'Intro.'], ['character', 'MAYA'], ['dialog', 'Hello.'], ['action', 'End.'], ['character', 'MAYA'], ['dialog', 'Hello.'],
  ]);
  place(v, 0); // end of a line with text
  v.pasteHTML(html);
  expect(lines(v).slice(0, 3)).toEqual([['action', 'Intro.'], ['character', 'MAYA'], ['dialog', 'Hello.']]);
  // The pasted lines are new blocks with their own ids.
  const ids = model(v).blocks.map((b) => b.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('US-028-AC2: pasting three paragraphs of plain text from another program creates three Action lines', () => {
  const v = mkView([['scene_heading', '']], { line: 0 });
  v.pasteText('She opens the door.\n\nRain.\n\nA car passes.');
  expect(lines(v)).toEqual([['action', 'She opens the door.'], ['action', 'Rain.'], ['action', 'A car passes.']]);
  const w = mkView([['scene_heading', 'INT. DINER - NIGHT'], ['action', '']], { line: 1 });
  w.pasteText('One.\r\nTwo.\r\nThree.');
  expect(lines(w)).toEqual([['scene_heading', 'INT. DINER - NIGHT'], ['action', 'One.'], ['action', 'Two.'], ['action', 'Three.']]);
});

test('US-028-AC3: pasting into the middle of a line splits it only if the pasted content has more than one paragraph', () => {
  const v = mkView([['action', 'Maya waits.']], { line: 0, offset: 5 });
  v.pasteText('quietly ');
  expect(lines(v)).toEqual([['action', 'Maya quietly waits.']]);
  expect(cursor(v)).toEqual({ line: 0, offset: 13 });
  const w = mkView([['dialog', 'Hello there.']], { line: 0, offset: 6 });
  w.pasteText('A.\nB.');
  expect(lines(w)).toEqual([['dialog', 'Hello '], ['action', 'A.'], ['action', 'B.'], ['dialog', 'there.']]);
});
