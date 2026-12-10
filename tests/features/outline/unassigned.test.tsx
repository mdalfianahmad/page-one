// @vitest-environment jsdom
// US-056: scenes with no beat stay visible.
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { advance } from '../files/support';
import { cardHeadings, click, model, openOutline, PATH, row, rowTitle, rows } from './support';

afterEach(cleanup);

const NO_BEATS = 'INT. KITCHEN - DAY\n\nToast burns.\n\nEXT. GARDEN - NIGHT\n\nOwls.\n';
const ABOVE = 'INT. KITCHEN - DAY\n\nToast burns.\n\n## First beat\n\nEXT. GARDEN - NIGHT\n\nOwls.\n';

test('US-056-AC1: scenes above the first beat appear in an "Unassigned" row at the top', async () => {
  await openOutline(ABOVE);
  const r = rows();
  expect(r.map(rowTitle)).toEqual(['Unassigned', 'First beat']);
  expect(cardHeadings(r[0]!)).toEqual(['INT. KITCHEN - DAY']);
  expect(cardHeadings(r[1]!)).toEqual(['EXT. GARDEN - NIGHT']);
});

test('US-056-AC2: a script with no beats shows every scene as Unassigned and offers "Add beats" with Free and Story Spine', async () => {
  await openOutline(NO_BEATS);
  const r = rows();
  expect(r.map(rowTitle)).toEqual(['Unassigned']);
  expect(cardHeadings(r[0]!)).toEqual(['INT. KITCHEN - DAY', 'EXT. GARDEN - NIGHT']);
  const add = within(row('Unassigned').parentElement!.parentElement!).getByRole('group', { name: 'Add beats' });
  expect(within(add).getAllByRole('button').map((b) => b.textContent)).toEqual(['Free', 'Story Spine']);
});

test('US-056-AC3: applying a template to a script with scenes adds the beats after the existing content and moves no scene', async () => {
  const app = await openOutline(NO_BEATS);
  const before = model().blocks.map((b) => b.id);
  await click(within(rows()[0]!.ownerDocument.body).getByRole('button', { name: 'Story Spine' }));
  const after = model().blocks;
  expect(after.slice(0, before.length).map((b) => b.id)).toEqual(before);
  expect(after.slice(before.length).map((b) => (b.kind === 'beat' ? b.title : b.kind))).toEqual([
    'Once upon a time', 'Every day', 'Until one day', 'Because of that', 'Because of that', 'Until finally', 'And ever since then',
  ]);
  // Both scenes are still Unassigned, above the new beats.
  expect(rows().map(rowTitle)[0]).toBe('Unassigned');
  expect(cardHeadings(rows()[0]!)).toEqual(['INT. KITCHEN - DAY', 'EXT. GARDEN - NIGHT']);
  await advance(app.platform, 1_000);
  const text = app.platform.fs.textOf(PATH)!;
  expect(text.startsWith(NO_BEATS)).toBe(true);
  expect(text.slice(NO_BEATS.length)).toBe(
    '\n## Once upon a time\n\n## Every day\n\n## Until one day\n\n## Because of that\n\n## Because of that\n\n## Until finally\n\n## And ever since then\n',
  );
});
