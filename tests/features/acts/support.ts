// Helpers for the act break tests.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { outline, settle } from '../outline/support';
import { launch } from '../files/support';

export const toggle = () => within(outline()).getByRole('button', { name: 'Act breaks' });
/** Act headings shown in the Outline, in order. */
export const actTitles = () => [...outline().querySelectorAll<HTMLElement>('.act-row .act-title')].map((i) => i.textContent ?? '');
export const actRows = () => [...outline().querySelectorAll<HTMLElement>('.act-row')];
/** Everything in the Outline in screen order: act titles as `# Name`, beats as their titles. */
export const sequence = () =>
  [...outline().querySelectorAll<HTMLElement>('.act-row, .outline-row[data-beat]')].map((el) =>
    el.classList.contains('act-row') ? `# ${el.querySelector('.act-title')!.textContent}` : el.querySelector<HTMLInputElement>('input.beat-title')!.value,
  );

/** A new script made through New script (Story Spine beats), shown in the Outline. */
export async function newScript() {
  const app = await launch();
  app.platform.dialog.answers.push('/w/New.fountain');
  fireEvent.click(screen.getByRole('button', { name: 'New script' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Story Spine' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Choose name and folder' })));
  await settle();
  await act(async () => fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'Outline' })));
  await settle();
  return app;
}

/** Turns act breaks on and inserts a named act break above beat `n`. */
export async function insertAct(n: number, name: string) {
  await act(async () => fireEvent.click(within(outline()).getByRole('button', { name: `Insert act break above beat ${n}` })));
  const field = within(outline()).getByRole('textbox', { name: 'Act name' });
  await act(async () => {
    fireEvent.change(field, { target: { value: name } });
    fireEvent.keyDown(field, { key: 'Enter' });
  });
  await settle();
}

export async function turn(on: boolean) {
  if ((toggle().getAttribute('aria-pressed') === 'true') !== on) await act(async () => fireEvent.click(toggle()));
  await settle();
}
