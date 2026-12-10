// @vitest-environment jsdom
// US-052: mark a beat done.
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance } from '../files/support';
import { chip, click, commit, model, openOutline, outline, PATH, row } from './support';

afterEach(cleanup);

const doneBox = (n: number) => within(row(`Beat ${n}`)).getByRole('checkbox', { name: `Beat ${n} done` }) as HTMLInputElement;
const beatDone = (title: string) => model().blocks.some((b) => b.kind === 'beat' && b.title === title && b.done);

test('US-052-AC1: Done can be set only on a beat with at least one scene', async () => {
  await openOutline();
  // Beat 2 has no scenes: Done cannot be set.
  expect(doneBox(2).disabled).toBe(true);
  await click(doneBox(2));
  expect(beatDone('Every day')).toBe(false);
  expect(chip(row('Beat 2'))).toBe('No scenes');
  // Beat 3 has two scenes: it can.
  expect(doneBox(3).disabled).toBe(false);
  await click(doneBox(3));
  expect(beatDone('Until one day')).toBe(true);
  expect(chip(row('Beat 3'))).toBe('Done');
});

test('US-052-AC2: Done is saved as [[beat: done]] under the beat and restored on open', async () => {
  const app = await openOutline();
  await click(doneBox(3));
  await click(doneBox(1)); // and cleared on beat 1
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  const text = app.platform.fs.textOf(PATH)!;
  expect(text).toContain('\n## Until one day\n\n= Dev arrives with a bag he should not have, and their ride disappears.\n\n[[beat: done]]\n\nEXT. LAUNDROMAT - CONTINUOUS\n');
  expect(text).toContain('\n## Once upon a time\n\n= Maya has rewritten page one of her script forty times.\n\nINT. LAUNDROMAT - NIGHT\n');
  cleanup();
  await openOutline(text);
  expect(chip(row('Beat 3'))).toBe('Done');
  expect(doneBox(3).checked).toBe(true);
  expect(chip(row('Beat 1'))).toBe('In progress');
  expect(doneBox(1).checked).toBe(false);
});

test('US-052-AC3: a Done beat with no scenes shows "No scenes"; its [[beat: done]] note stays in the file and counts again once it has a scene', async () => {
  const text = '## Plan A\n\n[[beat: done]]\n\n## Plan B\n\nINT. YARD - DAY\n\nRain.\n';
  const app = await openOutline(text);
  expect(chip(row('Beat 1'))).toBe('No scenes');
  // The Done control shows it is not in effect, and cannot clear the note.
  expect(doneBox(1).checked).toBe(false);
  expect(doneBox(1).disabled).toBe(true);
  // Another edit saves the file; the note is left as it is.
  await commit(within(row('Beat 2')).getByRole('textbox', { name: 'Beat 2 title' }), 'Plan C');
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  expect(app.platform.fs.textOf(PATH)).toBe('## Plan A\n\n[[beat: done]]\n\n## Plan C\n\nINT. YARD - DAY\n\nRain.\n');
  // Deleting Plan C gives its scene to Plan A, whose note takes effect again.
  await click(within(outline()).getByRole('button', { name: 'Delete beat 2' }));
  expect(chip(row('Beat 1'))).toBe('Done');
  expect(doneBox(1).checked).toBe(true);
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  expect(app.platform.fs.textOf(PATH)).toBe('## Plan A\n\n[[beat: done]]\n\nINT. YARD - DAY\n\nRain.\n');
});
