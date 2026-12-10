// Shared setup for the Outline tests: the real App on the fake drivers, a script opened through the
// files controller, then the Outline shown through the view switcher.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { beats, scenes } from '../../../src/core/derive';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { activeEditor } from '../../../src/features/editor';
import { fixtureText } from '../../support/fixtures';
import { openScript, settle } from '../autocomplete/support';

export { settle };
export const late = fixtureText('late-shift.fountain');
export const PATH = '/w/Script.fountain';

/** The expected values for a text, from the text itself through src/core/derive (US-096). */
export function derived(text: string) {
  const d = read(text);
  if (isEncodingError(d)) throw new Error('fixture');
  const l = layout(d as Doc, { paper: d.paper ?? 'letter' });
  return { doc: d as Doc, scenes: scenes(d as Doc, l), beats: beats(d as Doc, l) };
}

export async function switchTo(name: 'Script' | 'Outline' | 'Title Page') {
  await act(async () => fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name })));
  await settle();
}

/** Opens `text` and shows the Outline. */
export async function openOutline(text: string = late) {
  const app = await openScript(text, PATH);
  await switchTo('Outline');
  return app;
}

export const outline = () => screen.getByRole('region', { name: 'Outline' });
/** Beat rows (and the Unassigned row) in screen order. */
export const rows = () => [...outline().querySelectorAll<HTMLElement>('.outline-row')];
export const row = (name: string) => within(outline()).getByRole('region', { name });
export const rowTitle = (r: HTMLElement) =>
  r.dataset.beat ? (r.querySelector<HTMLInputElement>('input.beat-title')?.value ?? '') : (r.querySelector('.beat-label')?.textContent ?? '');
export const cardHeadings = (r: HTMLElement) => [...r.querySelectorAll('.scene-card .card-heading')].map((e) => e.textContent ?? '');
export const chip = (r: HTMLElement) => r.querySelector('.status-chip')?.textContent ?? '';
export const header = () => outline().querySelector('[data-testid="empty-beat-count"]')?.textContent ?? '';

/** The document the Outline is editing (the open script's editor). */
export const model = () => {
  const e = activeEditor();
  if (!e) throw new Error('no editor');
  return e.model();
};

/** Types into a field and commits it (focus leaves the field). */
export async function commit(field: HTMLElement, value: string) {
  await act(async () => {
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  });
  await settle();
}

export async function click(el: HTMLElement) {
  await act(async () => fireEvent.click(el));
  await settle();
}
