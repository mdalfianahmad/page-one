// @vitest-environment jsdom
// US-054: a one-line summary per scene.
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance } from '../files/support';
import { commit, derived, openOutline, outline, PATH } from './support';

afterEach(cleanup);

const summaryField = (n: number) => within(outline()).getByRole('textbox', { name: `Scene ${n} summary` }) as HTMLTextAreaElement;

test('US-054-AC1: editing a card summary saves it as a synopsis line under the scene heading', async () => {
  const app = await openOutline();
  await commit(summaryField(3), 'They ride in silence.');
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  const text = app.platform.fs.textOf(PATH)!;
  expect(text).toContain('\nINT. NIGHT BUS - LATER\n\n= They ride in silence.\n\nThe bus is empty');
  expect(derived(text).scenes[2]!.summary).toBe('They ride in silence.');
  expect(summaryField(3).value).toBe('They ride in silence.');
});

test('US-054-AC2: a summary with a line break is saved as one line, the break replaced by a space', async () => {
  const app = await openOutline();
  await commit(summaryField(3), 'They ride.\nNobody talks.');
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  const text = app.platform.fs.textOf(PATH)!;
  expect(text).toContain('\nINT. NIGHT BUS - LATER\n\n= They ride. Nobody talks.\n\nThe bus is empty');
});

test('US-054-AC3: clearing a summary removes the synopsis line and the card shows "What happens in this scene?"', async () => {
  const app = await openOutline();
  await commit(summaryField(1), '');
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  const text = app.platform.fs.textOf(PATH)!;
  expect(text).toContain('\nINT. LAUNDROMAT - NIGHT\n\n[[storyline: The bag]]\n\nRows of machines hum.');
  expect(text).not.toContain('= Maya waits with the pages.');
  expect(summaryField(1).value).toBe('');
  expect(summaryField(1).placeholder).toBe('What happens in this scene?');
});
