// @vitest-environment jsdom
// US-113: fixed scenes.
import { act, cleanup, fireEvent, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { read as readAny, write } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { click, derived, openOutline, outline, row } from '../outline/support';
import { allHeadings, card, drag, saved } from '../outline-moves/support';
import { blocks } from '../storyshape/support';

function read(text: string): Doc {
  const d = readAny(text);
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
}

afterEach(cleanup);

const fixButton = (n: number) => within(card(n)).getByRole('button', { name: `Fix scene ${n} in place` });
const moveButton = (n: number) => within(card(n)).getByRole('button', { name: `Move scene ${n}` });
const undo = () => act(async () => void fireEvent.keyDown(outline(), { key: 'z', ctrlKey: true }));

test('US-113-AC1: the Fix toggle marks a scene fixed with a lock and "Fixed", and each press is one undo step', async () => {
  await openOutline();
  expect(fixButton(3).getAttribute('aria-pressed')).toBe('false');
  expect(card(3).textContent).not.toContain('Fixed');
  await click(fixButton(3));
  expect(fixButton(3).getAttribute('aria-pressed')).toBe('true');
  expect(card(3).textContent).toContain('Fixed');
  expect(card(3).querySelector('.fixed-lock')).not.toBeNull();
  await click(fixButton(3));
  expect(fixButton(3).getAttribute('aria-pressed')).toBe('false');
  await click(fixButton(3));
  await undo();
  expect(fixButton(3).getAttribute('aria-pressed')).toBe('false');
});

test('US-113-AC2: a fixed scene cannot be dragged, and its Move button is disabled with the reason', async () => {
  await openOutline();
  await click(fixButton(4));
  const before = allHeadings();
  expect(moveButton(4)).toHaveProperty('disabled', true);
  expect(moveButton(4).getAttribute('title')).toBe('Fixed in place');
  await drag(card(4), card(2));
  expect(allHeadings()).toEqual(before);
  await drag(card(4), row('Beat 7').querySelector<HTMLElement>('.card-grid')!);
  expect(allHeadings()).toEqual(before);
});

test('US-113-AC3: other scenes still move past a fixed scene, which stays in its beat', async () => {
  await openOutline();
  // Scene 3 is alone in its beat; fixing it and moving scene 4 above scene 2 shifts its number only.
  const heading3 = allHeadings()[2]!;
  const beatOf = (h: string) =>
    [...outline().querySelectorAll<HTMLElement>('.outline-row')].find((r) => [...r.querySelectorAll('.card-heading')].some((e) => e.textContent === h))?.getAttribute('aria-label');
  const beat = beatOf(heading3);
  await click(fixButton(3));
  await drag(card(4), card(2));
  expect(allHeadings()[3]).toBe(heading3);
  expect(beatOf(heading3)).toBe(beat);
  expect(within(card(4)).getByRole('button', { name: 'Fix scene 4 in place' }).getAttribute('aria-pressed')).toBe('true');
});

test('US-113-AC4: a fixed scene is saved as [[fixed]] after the summary and storyline, read back fixed, and keeps it when the heading is edited', async () => {
  const app = await openOutline();
  await click(fixButton(1));
  await click(fixButton(3));
  const text = await saved(app);
  expect(text).toContain('INT. LAUNDROMAT - NIGHT\n\n= Maya waits with the pages. Dev turns up late and soaked, carrying a bag that clinks.\n\n[[storyline: The bag]]\n\n[[fixed]]\n\n');
  expect(text).toContain('INT. NIGHT BUS - LATER\n\n[[fixed]]\n\n');
  expect(derived(text).scenes.map((s) => s.fixed)).toEqual([true, false, true, false, false, false]);
  // Round trip: the file reads and writes back byte for byte, and the marker is never read as action.
  expect(write(read(text))).toBe(text);
  expect(read(text).blocks.some((b) => b.kind === 'element' && b.type === 'action' && b.spans.some((s) => s.text.includes('[[fixed]]')))).toBe(false);
  cleanup();
  // A file with the marker opens fixed.
  await openOutline(text);
  expect(fixButton(1).getAttribute('aria-pressed')).toBe('true');
  // A heading edited after reading keeps the mark when written.
  const doc = read(text);
  const h = doc.blocks.find((b) => b.kind === 'element' && b.type === 'scene_heading' && b.fixed)!;
  if (h.kind !== 'element') throw new Error('heading');
  delete h.src;
  h.spans = [{ text: 'INT. LAUNDROMAT - LATER' }];
  expect(write(doc)).toContain('INT. LAUNDROMAT - LATER\n\n= Maya waits');
  expect(derived(write(doc)).scenes[0]!.fixed).toBe(true);
});

test('US-113-AC5: the story shape block of a fixed scene says fixed in its accessible name', async () => {
  await openOutline();
  await click(fixButton(2));
  expect(blocks()[1]!.getAttribute('aria-label')).toMatch(/, fixed$/);
  expect(blocks()[0]!.getAttribute('aria-label')).not.toMatch(/fixed/);
});
