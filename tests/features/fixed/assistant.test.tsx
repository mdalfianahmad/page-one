// @vitest-environment jsdom
// US-113-AC6: AI tools see which scenes are fixed, and the format guide says what the mark means.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { read as readAny } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { LATE, ok, openLate } from '../assistant/support';

function read(text: string): Doc {
  const d = readAny(text);
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
}

test('US-113-AC6: get_script_summary gives each scene fixed true or false, and the format guide explains [[fixed]]', async () => {
  const text = LATE.replace('[[storyline: The rewrite]]', '[[storyline: The rewrite]]\n\n[[fixed]]');
  expect(text).not.toBe(LATE);
  const app = await openLate({ text });
  const out = await ok<{ scenes: { heading: string; fixed: boolean }[] }>(app, 'get_script_summary');
  expect(out.scenes.map((s) => s.fixed)).toEqual([false, false, false, true, false, false]);
  const guide = readFileSync(join(__dirname, '../../../src/assets/PAGE-ONE-FORMAT.md'), 'utf8');
  expect(guide).toContain('[[fixed]]');
  expect(guide).toMatch(/fixed[^\n]*not (be )?move/i);
  // The guide's own example reads with a fixed scene.
  const example = guide.slice(guide.indexOf('```'), guide.lastIndexOf('```'));
  expect(read(example.replace(/^```[a-z]*\n/, '')).blocks.some((b) => b.kind === 'element' && b.fixed === true)).toBe(true);
});
