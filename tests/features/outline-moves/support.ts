// Shared helpers for the scene-move tests: drag and drop between cards and rows, and the saved file.
import { act, fireEvent, within } from '@testing-library/react';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance } from '../files/support';
import { openOutline, outline, PATH, settle } from '../outline/support';

type App = Awaited<ReturnType<typeof openOutline>>;

/** A stand-in for the browser's DataTransfer (jsdom has none). */
export function dataTransfer() {
  const data = new Map<string, string>();
  return {
    dropEffect: 'none',
    effectAllowed: 'all',
    get types() {
      return [...data.keys()];
    },
    setData: (k: string, v: string) => void data.set(k, v),
    getData: (k: string) => data.get(k) ?? '',
    clearData: () => data.clear(),
    setDragImage: () => {},
  };
}

/** The card of scene `n` as numbered on screen. */
export const card = (n: number) => within(outline()).getByRole('article', { name: `Scene ${n}` });
export const cards = () => [...outline().querySelectorAll<HTMLElement>('.scene-card')];
export const cardNumbers = () => cards().map((c) => c.querySelector('.card-number')?.textContent ?? '');
export const allHeadings = () => cards().map((c) => c.querySelector('.card-heading')?.textContent ?? '');

/** Drags `from` and drops it on `to` (a card, or a row's card area), as the browser fires the events. */
export async function drag(from: HTMLElement, to: HTMLElement) {
  const dt = dataTransfer();
  await act(async () => {
    fireEvent.dragStart(from, { dataTransfer: dt });
    fireEvent.dragEnter(to, { dataTransfer: dt });
    fireEvent.dragOver(to, { dataTransfer: dt });
    fireEvent.drop(to, { dataTransfer: dt });
    fireEvent.dragEnd(from, { dataTransfer: dt });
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
