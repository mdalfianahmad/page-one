// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { read, write } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { setElement } from '../../../src/features/editor/commands';
import { lines, mkView, model, place, typeText } from './support';

afterEach(() => document.body.replaceChildren());

const readDoc = (text: string): Doc => {
  const d = read(text);
  if (isEncodingError(d)) throw new Error('fixture');
  return d;
};

test('US-023-AC1: text typed in Scene Heading, Shot, Character, or Transition is stored in upper case in the file', () => {
  const v = mkView([['scene_heading', ''], ['shot', ''], ['action', 'She looks up.'], ['character', ''], ['dialog', 'Hi there.'], ['transition', '']]);
  const typed: [number, string][] = [[0, 'int. diner - night'], [1, 'close on maya'], [3, 'maya'], [5, 'cut to:']];
  for (const [line, text] of typed) {
    place(v, line);
    typeText(v, text);
  }
  expect(lines(v)).toEqual([
    ['scene_heading', 'INT. DINER - NIGHT'], ['shot', 'CLOSE ON MAYA'], ['action', 'She looks up.'],
    ['character', 'MAYA'], ['dialog', 'Hi there.'], ['transition', 'CUT TO:'],
  ]);
  const file = write(model(v));
  for (const upper of ['INT. DINER - NIGHT', 'CLOSE ON MAYA', 'MAYA', 'CUT TO:']) expect(file).toContain(upper);
  expect(file).not.toMatch(/diner|maya|cut to/);
  expect(file).toContain('She looks up.');
});

test('US-023-AC2: changing an Action line "he runs" to Scene Heading stores "HE RUNS"', () => {
  const v = mkView([['action', 'he runs']], { line: 0, offset: 3 });
  setElement('scene_heading')(v.state, v.dispatch);
  expect(lines(v)).toEqual([['scene_heading', 'HE RUNS']]);
  expect(v.state.selection.head).toBe(1 + 3); // cursor kept
  const file = write(model(v));
  expect(file).toContain('HE RUNS');
  expect(file).not.toContain('he runs');
});

test('US-023-AC3: changing a Character line "MAYA" to Action keeps "MAYA"', () => {
  const v = mkView([['character', '']], { line: 0 });
  typeText(v, 'maya');
  setElement('action')(v.state, v.dispatch);
  expect(lines(v)).toEqual([['action', 'MAYA']]);
  expect(write(model(v))).toContain('MAYA');
});

test('US-023-AC4: text read from a file in these elements is not rewritten until that paragraph is edited', () => {
  const source = 'int. diner - night\n\nMaya waits.\n\n@maya\nHello.\n';
  const d = readDoc(source);
  const v = mkView(d);
  expect(lines(v)).toEqual([['scene_heading', 'int. diner - night'], ['action', 'Maya waits.'], ['character', 'maya'], ['dialog', 'Hello.']]);
  // Shown in capitals by the element's style (see the browser test); the stored text is untouched.
  expect(v.dom.querySelector('p.el-scene_heading')?.textContent).toBe('int. diner - night');
  // Editing another paragraph does not rewrite these.
  place(v, 1);
  typeText(v, ' Still.');
  const after = write(model(v, d));
  expect(after).toContain('int. diner - night\n');
  expect(after).toContain('@maya\n');
  expect(after).toContain('Maya waits. Still.');
  // Editing the heading itself rewrites it in upper case.
  place(v, 0);
  typeText(v, ' 2');
  expect(write(model(v, d))).toContain('INT. DINER - NIGHT 2');
});
