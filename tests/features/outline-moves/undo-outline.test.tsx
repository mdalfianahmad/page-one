// @vitest-environment jsdom
// US-027-AC5: undo in the Outline, one step per action, from where the action leaves the keyboard focus.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { commit, late, openOutline, outline, row, settle } from '../outline/support';
import { picker } from '../storylines/support';
import { card, saved } from './support';

afterEach(cleanup);

/** Ctrl+Z pressed wherever the focus is now. */
async function undo() {
  const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : outline();
  await act(async () => void fireEvent.keyDown(target, { key: 'z', ctrlKey: true }));
  await settle();
}

test('US-027-AC5: undo reverses card moves, beat changes, storyline changes, and summary edits made in the Outline, one step per action', async () => {
  const app = await openOutline();
  const texts = [late];
  // A card move (Move menu).
  await act(async () => fireEvent.click(within(card(4)).getByRole('button', { name: 'Move scene 4' })));
  await act(async () => fireEvent.click(within(screen.getByRole('menu', { name: 'Move scene 4' })).getByRole('menuitem', { name: 'Move up' })));
  texts.push(await saved(app));
  // A beat change.
  await commit(within(row('Beat 2')).getByRole('textbox', { name: 'Beat 2 title' }), 'Every single night');
  texts.push(await saved(app));
  // A summary edit.
  await commit(within(card(3)).getByRole('textbox', { name: 'Scene 3 summary' }), 'They argue on the bus.');
  texts.push(await saved(app));
  // A storyline change, made with the card's storyline picker, which keeps the focus.
  const pick = picker(5);
  pick.focus();
  await act(async () => fireEvent.change(pick, { target: { value: 'The rewrite' } }));
  await settle();
  texts.push(await saved(app));
  expect(new Set(texts).size).toBe(5);
  // Each undo reverses exactly one action, newest first.
  for (let k = texts.length - 2; k >= 0; k--) {
    await undo();
    expect(await saved(app)).toBe(texts[k]);
  }
});
