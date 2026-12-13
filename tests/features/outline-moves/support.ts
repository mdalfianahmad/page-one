// Shared helpers for the scene-move tests: drag and drop between cards and rows, and the saved file.
import { act, fireEvent, within } from '@testing-library/react';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance } from '../files/support';
import { openOutline, outline, PATH, settle } from '../outline/support';

type App = Awaited<ReturnType<typeof openOutline>>;

/** The card of scene `n` as numbered on screen. */
export const card = (n: number) => within(outline()).getByRole('article', { name: `Scene ${n}` });
export const cards = () => [...outline().querySelectorAll<HTMLElement>('.scene-card')];
export const cardNumbers = () => cards().map((c) => c.querySelector('.card-number')?.textContent ?? '');
export const allHeadings = () => cards().map((c) => c.querySelector('.card-heading')?.textContent ?? '');

/**
 * Drags `from` by its heading and drops it on `to` (a card, or a row's card area) with pointer events,
 * as the browser fires them for a mouse: the press, a move past the drag distance, the release.
 */
export async function drag(from: HTMLElement, to: HTMLElement) {
  const grip = from.querySelector<HTMLElement>('.card-heading') ?? from;
  const p = { pointerId: 1, isPrimary: true, button: 0 };
  await act(async () => {
    fireEvent.pointerDown(grip, { ...p, buttons: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(to, { ...p, buttons: 1, clientX: 10, clientY: 60 });
    fireEvent.pointerUp(to, { ...p, clientX: 10, clientY: 60 });
  });
  await settle();
}

export async function saved(app: App): Promise<string> {
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  return app.platform.fs.textOf(PATH)!;
}

/** `text` with the scene starting at `heading` (up to `end`) cut out and put in front of `before`. */
export function moveText(text: string, heading: string, end: string, before: string, from = 0): string {
  const a = text.indexOf(heading, from);
  const b = text.indexOf(end, a + heading.length);
  const piece = text.slice(a, b);
  const rest = text.slice(0, a) + text.slice(b);
  const at = rest.indexOf(before);
  return rest.slice(0, at) + piece + rest.slice(at);
}
