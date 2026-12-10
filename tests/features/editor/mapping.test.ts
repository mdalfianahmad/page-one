// @vitest-environment jsdom
// The brief's non-negotiables for the mapping between the editor and the document model.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { read, write } from '../../../src/core/fountain';
import { isEncodingError, type Doc, type ElementBlock } from '../../../src/core/model';
import { createEditorState } from '../../../src/features/editor/state';
import { toModel } from '../../../src/features/editor/mapping';
import { lines, mkView, model, place, press, typeText } from './support';

afterEach(() => document.body.replaceChildren());

const fixture = (name: string) => readFileSync(resolve(process.cwd(), 'fixtures', name), 'utf8');
const readDoc = (text: string): Doc => {
  const d = read(text);
  if (isEncodingError(d)) throw new Error('fixture');
  return d;
};

test('editor mapping: a script read from a file maps back losslessly; every unedited block keeps its src', () => {
  for (const name of ['late-shift.fountain', 'messy-ai.fountain']) {
    const text = fixture(name);
    const d = readDoc(text);
    const back = toModel(createEditorState(d).doc, d);
    expect(back.blocks).toHaveLength(d.blocks.length);
    back.blocks.forEach((b, i) => expect(b).toBe(d.blocks[i]!)); // the same objects, src included
    expect(write(back)).toBe(text);
  }
});

test('editor mapping: editing a block removes its src, and only that block changes in the file', () => {
  const text = fixture('late-shift.fountain');
  const d = readDoc(text);
  const v = mkView(d);
  const idx = d.blocks.findIndex((b) => b.kind === 'element' && b.type === 'action');
  place(v, idx); // one editor line per block
  typeText(v, ' Edited.');
  const back = model(v, d);
  const edited = back.blocks[idx] as ElementBlock;
  expect(edited.src).toBeUndefined();
  expect(edited.id).toBe(d.blocks[idx]!.id);
  back.blocks.forEach((b, i) => {
    if (i !== idx) expect(b).toBe(d.blocks[i]);
  });
  const out = write(back);
  expect(out).not.toBe(text);
  expect(out).toContain(' Edited.');
});

test('editor mapping: a new script is one empty Scene Heading, and an empty element is never written', () => {
  const v = mkView(null as unknown as Doc);
  expect(lines(v)).toEqual([['scene_heading', '']]);
  expect(model(v).blocks).toEqual([]);
  place(v, 0);
  typeText(v, 'int. diner - night');
  press(v, 'Enter');
  press(v, 'Enter'); // empty action -> scene heading, still empty
  const out = model(v);
  expect(out.blocks.map((b) => (b as ElementBlock).type)).toEqual(['scene_heading']);
  expect(write(out)).toBe('INT. DINER - NIGHT\n');
});

test('editor mapping: a split line gets a new id; scene summary and storyline stay with the original heading', () => {
  const d = readDoc('INT. DINER - NIGHT\n\nMaya waits.\n');
  const heading = d.blocks[0] as ElementBlock;
  const withMeta: Doc = { ...d, blocks: [{ ...heading, summary: 'Maya waits', storyline: 'Maya' }, d.blocks[1]!] };
  const v = mkView(withMeta, { line: 0, offset: 4 });
  press(v, 'Enter');
  const out = model(v, withMeta).blocks as ElementBlock[];
  expect(out[0]!.id).toBe(heading.id);
  expect(out[0]!.summary).toBe('Maya waits');
  expect(out[1]!.id).not.toBe(heading.id);
  expect(out[1]!.summary).toBeUndefined();
  expect(new Set(out.map((b) => b.id)).size).toBe(out.length);
});
