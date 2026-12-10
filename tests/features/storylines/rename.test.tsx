// @vitest-environment jsdom
// US-058-AC3 and AC4: renaming and deleting a storyline across all its scenes.
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { click, commit, derived, late, model, openOutline, outline } from '../outline/support';
import { saved } from '../outline-moves/support';
import { label, listed, panel } from './support';

afterEach(cleanup);

const undo = () => act(async () => void fireEvent.keyDown(outline(), { key: 'z', ctrlKey: true }));

test('US-058-AC3: renaming a storyline updates every scene that uses it in one undo step', async () => {
  const app = await openOutline();
  await commit(within(panel()).getByRole('textbox', { name: 'Storyline The bag name' }), 'The duffel');
  expect([1, 2, 6].map(label)).toEqual(['The duffel', 'The duffel', 'The duffel']);
  expect(listed()).toEqual(['The duffel', 'The rewrite']);
  const text = await saved(app);
  expect(text).not.toContain('The bag]]');
  expect(derived(text).scenes.map((s) => s.storyline)).toEqual(['The duffel', 'The duffel', null, 'The rewrite', null, 'The duffel']);
  // One undo puts every scene back.
  await undo();
  expect([1, 2, 6].map(label)).toEqual(['The bag', 'The bag', 'The bag']);
  expect(listed()).toEqual(['The bag', 'The rewrite']);
  expect(await saved(app)).toBe(late);
  expect(model().blocks.length).toBe(derived(late).doc.blocks.length);
});

test('US-058-AC4: deleting a storyline removes the note from its scenes and keeps the scenes', async () => {
  const app = await openOutline();
  const before = derived(late).scenes;
  await click(within(panel()).getByRole('button', { name: 'Delete storyline The bag' }));
  expect(listed()).toEqual(['The rewrite']);
  expect([1, 2, 6].map(label)).toEqual(['No storyline', 'No storyline', 'No storyline']);
  const text = await saved(app);
  // Only the three notes are gone: every scene, its summary, and its text are still there.
  expect(text).toBe(late.split('[[storyline: The bag]]\n\n').join(''));
  const after = derived(text).scenes;
  expect(after.map((s) => [s.heading, s.summary, s.blockIds.length])).toEqual(before.map((s) => [s.heading, s.summary, s.blockIds.length]));
});
