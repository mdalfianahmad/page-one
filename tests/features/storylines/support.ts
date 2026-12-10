// Helpers for the storyline tests.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { outline, settle } from '../outline/support';
import { card } from '../outline-moves/support';

export const picker = (n: number) => within(card(n)).getByRole('combobox', { name: `Scene ${n} storyline` }) as HTMLSelectElement;
export const label = (n: number) => card(n).querySelector('.storyline-label')?.textContent ?? '';
export const panel = () => within(outline()).getByRole('region', { name: 'Storylines' });
/** Storyline names as listed in the Storylines panel. */
export const listed = () => [...panel().querySelectorAll<HTMLInputElement>('input.storyline-name')].map((i) => i.value);

export async function choose(n: number, option: string) {
  await act(async () => fireEvent.change(picker(n), { target: { value: within(picker(n)).getByRole('option', { name: option }).getAttribute('value') } }));
  await settle();
}

/** Picks "New storyline…" on scene `n`'s card and names it. */
export async function create(n: number, name: string) {
  await choose(n, 'New storyline…');
  const field = within(card(n)).getByRole('textbox', { name: `Scene ${n} new storyline` });
  await act(async () => {
    fireEvent.change(field, { target: { value: name } });
    fireEvent.keyDown(field, { key: 'Enter' });
  });
  await settle();
}

export { screen };
