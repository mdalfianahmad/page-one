// @vitest-environment jsdom
// US-055-AC4: one undo reverses one move.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { late, model, openOutline, outline } from '../outline/support';
import { allHeadings, card, drag, saved } from './support';

afterEach(cleanup);

const undo = () => act(async () => void fireEvent.keyDown(outline(), { key: 'z', ctrlKey: true }));

test('US-055-AC4: one undo reverses one move', async () => {
  const app = await openOutline();
  const ids0 = model().blocks.map((b) => b.id);
  const headings0 = allHeadings();
  await drag(card(4), card(2));
  const ids1 = model().blocks.map((b) => b.id);
  const headings1 = allHeadings();
  const text1 = await saved(app);
  // A second move of the same scene straight after (touching the same lines), from the Move menu.
  await act(async () => fireEvent.click(within(card(2)).getByRole('button', { name: 'Move scene 2' })));
  await act(async () => fireEvent.click(within(screen.getByRole('menu', { name: 'Move scene 2' })).getByRole('menuitem', { name: 'Move up' })));
  expect(model().blocks.map((b) => b.id)).not.toEqual(ids1);
  await undo();
  expect(model().blocks.map((b) => b.id)).toEqual(ids1);
  expect(allHeadings()).toEqual(headings1);
  expect(await saved(app)).toBe(text1);
  await undo();
  expect(model().blocks.map((b) => b.id)).toEqual(ids0);
  expect(allHeadings()).toEqual(headings0);
  expect(await saved(app)).toBe(late);
});
