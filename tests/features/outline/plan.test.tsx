// @vitest-environment jsdom
// US-050: the plan on one screen.
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { fixtureText } from '../../support/fixtures';
import { cardHeadings, chip, derived, header, late, openOutline, outline, rowTitle, rows } from './support';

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

test('US-050-AC5: above the beat rows the left column is headed "Beats" and the right "Scenes"', async () => {
  await openOutline();
  const heads = within(outline()).getByRole('group', { name: 'Columns' });
  const labels = [...heads.querySelectorAll('.section-label')];
  expect(labels.map((e) => e.textContent)).toEqual(['Beats', 'Scenes']);
  expect(labels[0]!.classList.contains('beat-column')).toBe(true);
  expect(labels[1]!.classList.contains('card-grid-head')).toBe(true);
  // The headings come before the first beat row.
  const first = rows()[0]!;
  expect(heads.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('US-050-AC7: the header count shows only while a beat has no scenes', async () => {
  await openOutline(fixtureText('feature-120.fountain'));
  expect(derived(fixtureText('feature-120.fountain')).beats.every((b) => b.sceneIds.length > 0)).toBe(true);
  expect(outline().querySelector('[data-testid="empty-beat-count"]')).toBeNull();
  expect(outline().querySelector('.outline-intro')!.textContent).toBe("Beats are the plan. Scenes are what's written.");
});
