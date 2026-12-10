// @vitest-environment jsdom
// US-061-AC1: scratchpad text saves in the trailing `/* page-one` block and restores on open.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { read } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { activePages } from '../../../src/features/pages';
import { createFakePlatform } from '../../../src/platform/fake';
import { openScript, pad, PATH, SCRIPT, typeNotes } from './support';

afterEach(cleanup);

const doc = (text: string): Doc => {
  const d = read(text);
  if (isEncodingError(d)) throw new Error('not UTF-8');
  return d;
};

test('US-061-AC1: scratchpad text saves in the trailing /* page-one block and restores on open', async () => {
  const before = `${SCRIPT}\n/* page-one\nscratchpad:\nWhat is in the bag?\n*/\n`;
  const platform = createFakePlatform();
  const first = await openScript(before, platform);
  // Restored on open.
  expect(pad().value).toBe('What is in the bag?');

  await typeNotes(first.platform, 'What is in the bag?\nCut line: move to the bus.');
  const saved = platform.fs.textOf(PATH)!;
  // The script itself is unchanged; the notes are the file's trailing comment block.
  expect(saved.startsWith(SCRIPT)).toBe(true);
  expect(saved).toMatch(/\n\/\* page-one\n(?:paper: [a-z0-9]+\n)?scratchpad:\nWhat is in the bag\?\nCut line: move to the bus\.\n\*\/\n?$/);
  expect(doc(saved).scratchpad).toBe('What is in the bag?\nCut line: move to the bus.');
  expect(doc(saved).blocks.map((b) => b.kind === 'element' && b.spans.map((s) => s.text).join(''))).toEqual(['INT. DINER - NIGHT', 'Maya waits.']);

  // The notes never reach the layout (non-negotiable): no laid-out line holds them.
  const laidOut = activePages()!.pagination().result.pages.flatMap((pg) => pg.lines.map((l) => l.text)).join('\n');
  expect(laidOut).toContain('Maya waits.');
  expect(laidOut).not.toContain('bag');
  expect(laidOut).not.toContain('Cut line');

  // Reopened in a new launch: the panel shows the saved notes.
  cleanup();
  await openScript('', platform);
  expect(pad().value).toBe('What is in the bag?\nCut line: move to the bus.');
});
