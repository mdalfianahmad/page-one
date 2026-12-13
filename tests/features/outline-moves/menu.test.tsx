// @vitest-environment jsdom
// US-055-AC3: the card's Move menu gives the same results as dragging.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { openOutline, row } from '../outline/support';
import { card, drag, saved } from './support';

afterEach(cleanup);

/** Opens scene `n`'s Move menu and picks `item`. */
async function menu(n: number, item: string) {
  await act(async () => fireEvent.click(within(card(n)).getByRole('button', { name: `Move scene ${n}` })));
  const m = screen.getByRole('menu', { name: `Move scene ${n}` });
  await act(async () => fireEvent.click(within(m).getByRole('menuitem', { name: item })));
}

async function byDrag(f: () => Promise<void>) {
  const app = await openOutline();
  await f();
  const text = await saved(app);
  cleanup();
  return text;
}

test('US-055-AC3: the Move menu offers Move up, Move down, and Move to beat, with the same results as dragging', async () => {
  // Move up three times takes scene 4 above scene 2, as the drag does.
  const dragged = await byDrag(() => drag(card(4), card(2)));
  let app = await openOutline();
  await act(async () => fireEvent.click(within(card(4)).getByRole('button', { name: 'Move scene 4' })));
  const items = within(screen.getByRole('menu', { name: 'Move scene 4' })).getAllByRole('menuitem').map((i) => i.textContent);
  expect(items.slice(0, 2)).toEqual(['Move up', 'Move down']);
  expect(within(screen.getByRole('menu', { name: 'Move scene 4' })).getByRole('group', { name: 'Move to beat' })).toBeTruthy();
  await act(async () => fireEvent.keyDown(screen.getByRole('menu', { name: 'Move scene 4' }), { key: 'Escape' }));
  expect(screen.queryByRole('menu')).toBeNull();
  await menu(4, 'Move up'); // to the end of beat 3, still scene 4
  await menu(4, 'Move up'); // in front of scene 3
  await menu(3, 'Move up'); // in front of scene 2
  expect(await saved(app)).toBe(dragged);
  cleanup();

  // Move down from the last scene of a beat goes to the start of the next beat, as dropping it on that beat's first card.
  const down = await byDrag(() => drag(card(3), card(4)));
  app = await openOutline();
  await menu(3, 'Move down');
  expect(await saved(app)).toBe(down);
  cleanup();

  // Move to beat goes to the end of that beat's scenes, as dropping it on the beat's row.
  const toBeat = await byDrag(() => drag(card(1), row('Beat 5').querySelector<HTMLElement>('.card-grid')!));
  app = await openOutline();
  await menu(1, 'Beat 5: Because of that');
  expect(await saved(app)).toBe(toBeat);
});

test('US-092-AC2: opening and closing the Move menu with the mouse leaves focus on the Move button, not on the page', async () => {
  await openOutline();
  const button = within(card(2)).getByRole('button', { name: 'Move scene 2' });
  // As a mouse click: the press, then the click. The menu keeps the press from moving focus.
  const mouseClick = async (el: HTMLElement) =>
    act(async () => {
      fireEvent.mouseDown(el);
      fireEvent.mouseUp(el);
      fireEvent.click(el);
    });
  await mouseClick(button);
  expect(screen.getByRole('menu', { name: 'Move scene 2' })).toBeTruthy();
  await mouseClick(button);
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(button);
  // Picking an item with the mouse also returns focus to that card's Move button.
  await mouseClick(button);
  await mouseClick(within(screen.getByRole('menu', { name: 'Move scene 2' })).getByRole('menuitem', { name: 'Move down' }));
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(within(card(3)).getByRole('button', { name: 'Move scene 3' }));
});
