// @vitest-environment jsdom
// US-061-AC3: scratchpad text containing `*/` is saved escaped as `*\/`, the block still ends at its own
// `*/`, and the text reopens unchanged.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { read } from '../../../src/core/fountain';
import { isEncodingError } from '../../../src/core/model';
import { createFakePlatform } from '../../../src/platform/fake';
import { openScript, pad, PATH, SCRIPT, typeNotes } from './support';

afterEach(cleanup);

test('US-061-AC3: */ in the scratchpad is saved as *\\/, the block ends at its own */, and the text reopens unchanged', async () => {
  const notes = 'Keep the /* aside */ in scene 2.\n*/\nEnd of notes.';
  const platform = createFakePlatform();
  const app = await openScript(SCRIPT, platform);
  await typeNotes(app.platform, notes);

  const saved = platform.fs.textOf(PATH)!;
  const block = saved.slice(saved.indexOf('/* page-one'));
  expect(block).toBe('/* page-one\nscratchpad:\nKeep the /* aside *\\/ in scene 2.\n*\\/\nEnd of notes.\n*/\n');
  // Exactly one `*/` in the block: its own end.
  expect(block.split('*/')).toHaveLength(2);
  const d = read(saved);
  if (isEncodingError(d)) throw new Error('not UTF-8');
  expect(d.scratchpad).toBe(notes);
  expect(d.blocks).toHaveLength(2);

  cleanup();
  await openScript('', platform);
  expect(pad().value).toBe(notes);
});
