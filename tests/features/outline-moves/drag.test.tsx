// @vitest-environment jsdom
// US-055: moving scenes by drag.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { cardHeadings, derived, late, model, openOutline, row } from '../outline/support';
import { allHeadings, card, cardNumbers, drag, moveText, saved } from './support';

afterEach(cleanup);

const H = derived(late).scenes.map((s) => s.heading);

test('US-055-AC1: dragging scene 4 above scene 2 moves its heading and everything up to the next section, and renumbers the cards', async () => {
  const app = await openOutline();
  const ids = model().blocks.map((b) => b.id);
  await drag(card(4), card(2));
  expect(allHeadings()).toEqual([H[0], H[3], H[1], H[2], H[4], H[5]]);
  expect(cardNumbers()).toEqual(['1', '2', '3', '4', '5', '6']);
  // The moved blocks are the same blocks (same ids), in a new order.
  expect([...model().blocks.map((b) => b.id)].sort()).toEqual([...ids].sort());
  // Byte for byte: the file is the same paragraphs, scene 4 now in front of scene 2.
  const text = await saved(app);
  expect(text).toBe(moveText(late, 'INT. PRODUCTION OFFICE - DAY', '## Because of that', 'EXT. LAUNDROMAT - CONTINUOUS', late.indexOf('## Because of that')));
});

test('US-055-AC2: dragging a card into another beat moves its text under that beat', async () => {
  const app = await openOutline();
  // Scene 1 (beat 1) dropped on beat 2's card area, which has no scenes yet.
  await drag(card(1), row('Beat 2').querySelector<HTMLElement>('.card-grid')!);
  expect(cardHeadings(row('Beat 1'))).toEqual([]);
  expect(cardHeadings(row('Beat 2'))).toEqual([H[0]]);
  const text = await saved(app);
  expect(text).toBe(moveText(late, 'INT. LAUNDROMAT - NIGHT', '## Every day', '## Until one day'));
  expect(derived(text).beats.map((b) => b.sceneIds.length)).toEqual([0, 1, 2, 1, 1, 1, 0]);
  // Dropped on a row that has scenes, it goes after them (the end of that beat).
  await drag(card(4), row('Beat 3').querySelector<HTMLElement>('.card-grid')!);
  expect(cardHeadings(row('Beat 3'))).toEqual([H[1], H[2], H[3]]);
});
