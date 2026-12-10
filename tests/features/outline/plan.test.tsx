// @vitest-environment jsdom
// US-050: the plan on one screen.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { cardHeadings, chip, derived, header, late, openOutline, rowTitle, rows } from './support';

afterEach(cleanup);

test('US-050-AC1: late-shift shows 7 beat rows in order, each with its scenes as cards', async () => {
  await openOutline();
  const want = derived(late);
  const r = rows();
  expect(want.beats.map((b) => b.title)).toEqual([
    'Once upon a time', 'Every day', 'Until one day', 'Because of that', 'Because of that', 'Until finally', 'And ever since then',
  ]);
  expect(r.map(rowTitle)).toEqual(want.beats.map((b) => b.title));
  const headingOf = (id: string) => want.scenes.find((s) => s.id === id)!.heading;
  expect(r.map(cardHeadings)).toEqual(want.beats.map((b) => b.sceneIds.map(headingOf)));
  expect(r.map(cardHeadings).map((c) => c.length)).toEqual([1, 0, 2, 1, 1, 1, 0]);
  // Each card names its scene number, from derive.
  const numbers = r.flatMap((x) => [...x.querySelectorAll('.scene-card .card-number')].map((e) => e.textContent));
  expect(numbers).toEqual(['1', '2', '3', '4', '5', '6']);
});

test('US-050-AC2: the header reads "2 of 7 beats have no scenes yet"', async () => {
  await openOutline();
  expect(header()).toBe('2 of 7 beats have no scenes yet');
});

test('US-050-AC3: beats 2 and 7 show "No scenes", beat 1 shows "Done", the others "In progress"', async () => {
  await openOutline();
  expect(rows().map(chip)).toEqual(['Done', 'No scenes', 'In progress', 'In progress', 'In progress', 'In progress', 'No scenes']);
});
