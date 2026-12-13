// @vitest-environment jsdom
// US-055: moving scenes by drag.
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { cardHeadings, derived, late, model, openOutline, outline, row, settle } from '../outline/support';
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

// A drag whose release never reaches the page (the writer switches apps mid-drag, or the release lands
// outside the window) must end without a move, so that the next ordinary click does not move a scene.
const P = { pointerId: 1, isPrimary: true, button: 0 };

/** Presses on scene `n`'s heading and moves past the drag distance over scene 2, button held. */
async function startDrag(n: number) {
  const grip = card(n).querySelector<HTMLElement>('.card-heading')!;
  await act(async () => {
    fireEvent.pointerDown(grip, { ...P, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(card(2), { ...P, buttons: 1, clientX: 10, clientY: 60 });
  });
  expect(document.documentElement.hasAttribute('data-scene-drag')).toBe(true);
}

/** An ordinary click into scene 2's summary field: press and release there. */
async function clickSummary() {
  const field = within(card(2)).getByRole('textbox', { name: 'Scene 2 summary' });
  await act(async () => {
    fireEvent.pointerDown(field, { ...P, buttons: 1, clientX: 10, clientY: 60 });
    fireEvent.pointerUp(field, { ...P, buttons: 0, clientX: 10, clientY: 60 });
    fireEvent.click(field);
  });
}

/** After `lose`, the drag is over, and a release then a click over scene 2 move nothing. */
async function cancelledBy(lose: () => void) {
  await openOutline();
  const before = allHeadings();
  await startDrag(4);
  await act(async () => lose());
  expect(document.documentElement.hasAttribute('data-scene-drag')).toBe(false);
  expect(card(4).hasAttribute('data-dragging')).toBe(false);
  expect(outline().querySelector('[data-drop-target]')).toBeNull();
  // The original release, arriving late over scene 2, and a click into scene 2: still no move.
  await act(async () => {
    fireEvent.pointerUp(card(2), { ...P, buttons: 0, clientX: 10, clientY: 60 });
  });
  await clickSummary();
  await settle();
  expect(allHeadings()).toEqual(before);
}

test('US-055-AC1: a drag cancelled by the window losing focus (switching apps) moves nothing, and the next click elsewhere moves nothing', async () => {
  await cancelledBy(() => fireEvent.blur(window));
});

test('US-055-AC1: a drag cancelled when the page is hidden moves nothing', async () => {
  await cancelledBy(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    delete (document as { visibilityState?: string }).visibilityState;
  });
});

test('US-055-AC1: a pointer move with no button held cancels the drag (the release happened outside the page)', async () => {
  await cancelledBy(() => fireEvent.pointerMove(card(2), { ...P, buttons: 0, clientX: 12, clientY: 62 }));
});

test('US-055-AC1: losing pointer capture cancels the drag', async () => {
  await cancelledBy(() => fireEvent(card(4), new Event('lostpointercapture', { bubbles: true })));
});

test('US-055-AC1: pointercancel cancels the drag', async () => {
  await cancelledBy(() => fireEvent.pointerCancel(card(2), { ...P, buttons: 0 }));
});

test('US-055-AC1: Escape cancels the drag', async () => {
  await cancelledBy(() => fireEvent.keyDown(document.body, { key: 'Escape' }));
});

test('US-055-AC1: a click into a control while a drag is somehow still live never moves a scene', async () => {
  await openOutline();
  const before = allHeadings();
  await startDrag(4);
  await clickSummary();
  await settle();
  expect(allHeadings()).toEqual(before);
  expect(document.documentElement.hasAttribute('data-scene-drag')).toBe(false);
});
