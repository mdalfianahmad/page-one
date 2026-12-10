// @vitest-environment jsdom
// US-077: the format guide for AI tools.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { commands } from '../../../src/app/registries';
import { read } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { filesFor } from '../../../src/features/files/controller';
import { launch, noticeTexts, openScript, settle } from './support';

afterEach(cleanup);

const GUIDE_FILE = resolve(__dirname, '../../../src/assets/PAGE-ONE-FORMAT.md');
const guide = () => readFileSync(GUIDE_FILE, 'utf8');
const example = () => {
  const m = /```fountain\n([\s\S]*?)```/.exec(guide());
  if (!m) throw new Error('no fountain example in the guide');
  return m[1]!;
};
const saveGuide = () => commands().find((c) => c.label === 'Save format guide next to script')!;

test('US-077-AC1: "Save format guide next to script" writes PAGE-ONE-FORMAT.md in the script\'s folder', async () => {
  const app = await openScript();
  expect(app.platform.fs.textOf('/w/PAGE-ONE-FORMAT.md')).toBeUndefined();
  await act(async () => void (await saveGuide().run(app.ctx)));
  expect(app.platform.fs.textOf('/w/PAGE-ONE-FORMAT.md')).toBe(guide());
  expect(noticeTexts(app.ctx).join('\n')).toContain('/w/PAGE-ONE-FORMAT.md');
});

test('US-077-AC1: if the guide cannot be written, nothing is written and the writer is told why', async () => {
  const app = await openScript();
  app.platform.fs.failNext('writeSibling', 'permission', 'Permission denied');
  await act(async () => void (await saveGuide().run(app.ctx)));
  expect(app.platform.fs.textOf('/w/PAGE-ONE-FORMAT.md')).toBeUndefined();
  expect(noticeTexts(app.ctx).join('\n')).toContain('Permission denied');
});

test('US-077-AC1: with no script open the command is not available', async () => {
  const app = await launch();
  expect(saveGuide().enabled!(app.ctx)).toBe(false);
});

test('US-077-AC2: the guide covers every file convention, with a complete example', () => {
  const g = guide();
  for (const key of ['Title:', 'Credit:', 'Author:', 'Source:', 'Copyright:', 'Contact:']) expect(g).toContain(key);
  for (const convention of [
    'UTF-8',
    '.fountain',
    'line endings',
    '# ',
    '## ',
    '= ',
    '[[beat: done]]',
    '[[storyline: ',
    '[[shot]]',
    '[[text]]',
    '**bold**',
    '*italic*',
    '_underline_',
    '/* page-one',
    'paper: letter',
    'scratchpad:',
    '*\\/',
  ])
    expect(g).toContain(convention);
  // Forcing markers.
  for (const marker of ['`.`', '`!`', '`@`', '`>`']) expect(g).toContain(marker);
  // The example uses every element and structure the app reads.
  const d = read(example()) as Doc;
  expect(isEncodingError(d)).toBe(false);
  const kinds = new Set(d.blocks.map((b) => (b.kind === 'element' ? b.type : b.kind)));
  for (const k of ['act', 'beat', 'scene_heading', 'action', 'character', 'dialog', 'parenthetical', 'transition', 'shot', 'text'])
    expect(kinds).toContain(k);
  expect(d.titlePage.map((f) => f.key)).toEqual(['Title', 'Credit', 'Author', 'Source', 'Copyright', 'Contact']);
  expect(d.paper).toBe('letter');
  expect(d.scratchpad).toContain('*/');
  expect(d.blocks.some((b) => b.kind === 'beat' && b.done && b.description)).toBe(true);
  expect(d.blocks.some((b) => b.kind === 'element' && b.summary && b.storyline)).toBe(true);
  const spans = d.blocks.flatMap((b) => (b.kind === 'element' ? b.spans : []));
  expect(spans.some((s) => s.bold) && spans.some((s) => s.italic) && spans.some((s) => s.underline)).toBe(true);
});

test('US-077-AC3: a file that follows the guide exactly opens with an empty File notes list', async () => {
  const d = read(example()) as Doc;
  expect(d.diagnostics).toEqual([]);
  const app = await launch({ before: (p) => p.fs.putScript('/w/guide.fountain', example()) });
  await act(async () => app.platform.window.drop('/w/guide.fountain'));
  await settle();
  expect(filesFor(app.ctx).state().path).toBe('/w/guide.fountain');
  expect(filesFor(app.ctx).state().notes).toEqual([]);
});

test('US-077-AC4: the same guide is in the repository', async () => {
  expect(existsSync(GUIDE_FILE)).toBe(true);
  const app = await openScript();
  await act(async () => void (await saveGuide().run(app.ctx)));
  expect(app.platform.fs.textOf('/w/PAGE-ONE-FORMAT.md')).toBe(readFileSync(GUIDE_FILE, 'utf8'));
});
