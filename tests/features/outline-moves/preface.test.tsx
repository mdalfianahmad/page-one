// @vitest-environment jsdom
// US-055-AC5: text above a beat's first scene stays with the beat.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { openOutline } from '../outline/support';
import { card, drag, saved } from './support';

afterEach(cleanup);

const TEXT = [
  '## One',
  '',
  'Opening thoughts before any scene.',
  '',
  'INT. ALPHA - DAY',
  '',
  'Alpha body.',
  '',
  '## Two',
  '',
  "Two's preface.",
  '',
  'INT. BRAVO - DAY',
  '',
  'Bravo body.',
  '',
].join('\n');

async function menu(n: number, item: string) {
  await act(async () => fireEvent.click(within(card(n)).getByRole('button', { name: `Move scene ${n}` })));
  await act(async () => fireEvent.click(within(screen.getByRole('menu', { name: `Move scene ${n}` })).getByRole('menuitem', { name: item })));
}

const prefacesStay = (text: string) => {
  expect(text.startsWith('## One\n\nOpening thoughts before any scene.\n\n')).toBe(true);
  expect(text).toContain("## Two\n\nTwo's preface.\n\n");
};

test('US-055-AC5: text before the first scene heading in a beat stays with the beat and does not move with any scene', async () => {
  // Move down from beat One into beat Two: in front of Bravo, below Two's preface.
  let app = await openOutline(TEXT);
  await menu(1, 'Move down');
  let text = await saved(app);
  prefacesStay(text);
  expect(text).toBe("## One\n\nOpening thoughts before any scene.\n\n## Two\n\nTwo's preface.\n\nINT. ALPHA - DAY\n\nAlpha body.\n\nINT. BRAVO - DAY\n\nBravo body.\n");
  cleanup();
  // Bravo up into beat One: its preface does not go with it.
  app = await openOutline(TEXT);
  await menu(2, 'Move up');
  text = await saved(app);
  prefacesStay(text);
  expect(text.indexOf('INT. BRAVO - DAY')).toBeLessThan(text.indexOf('## Two'));
  cleanup();
  // Dragged onto Bravo's card: in front of Bravo, below the preface.
  app = await openOutline(TEXT);
  await drag(card(1), card(2));
  prefacesStay(await saved(app));
});
