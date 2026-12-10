// @vitest-environment jsdom
// US-058-AC5: storyline colours, from a fixed list in order of first appearance, always with the name.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { STORYLINE_COLOURS, storylineColour } from '../../../src/features/storylines/colours';
import { openOutline } from '../outline/support';
import { card } from '../outline-moves/support';
import { create, panel } from './support';

afterEach(cleanup);

const css = (path: string) => readFileSync(join(__dirname, '../../../src', path), 'utf8');
/** The card background (--page) in each theme, as the app defines it. */
function cardColour(theme: 'light' | 'dark'): string {
  const app = css('app/app.css');
  const block = theme === 'light' ? app.slice(app.indexOf(':root {'), app.indexOf('}')) : app.slice(app.indexOf(":root[data-theme='dark']"));
  return /--page:\s*(#[0-9a-fA-F]{6})/.exec(block)![1]!;
}
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test('US-058-AC5: the first six colours are distinguishable at 3:1 against the card in light and dark, assigned in order of first appearance, always with the name', async () => {
  for (const theme of ['light', 'dark'] as const) {
    const list = STORYLINE_COLOURS[theme];
    expect(list).toHaveLength(6);
    expect(new Set(list.map((c) => c.fill.toLowerCase())).size).toBe(6);
    for (const c of list) {
      expect(contrast(c.fill, cardColour(theme))).toBeGreaterThanOrEqual(3);
      expect(contrast(c.fill, c.text)).toBeGreaterThanOrEqual(4.5);
    }
  }
  // The stylesheet uses exactly these values.
  const sheet = css('features/storylines/storylines.css').toLowerCase();
  for (const c of [...STORYLINE_COLOURS.light, ...STORYLINE_COLOURS.dark]) expect(sheet).toContain(c.fill.toLowerCase());
  // Order of first appearance in the file; the list repeats after six.
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  expect(names.map((n) => storylineColour(n, names))).toEqual([1, 2, 3, 4, 5, 6, 1]);

  await openOutline();
  await create(3, 'Cold open'); // appears in the file between The bag and The rewrite
  const swatch = (n: number) => card(n).querySelector('.storyline-swatch')!;
  expect(swatch(1).className).toContain('storyline-c1'); // The bag
  expect(swatch(3).className).toContain('storyline-c2'); // Cold open
  expect(swatch(4).className).toContain('storyline-c3'); // The rewrite
  expect(swatch(5).className).toContain('storyline-none');
  // The name is always shown with the colour: on the cards and in the Storylines panel.
  for (const [n, name] of [[1, 'The bag'], [3, 'Cold open'], [4, 'The rewrite'], [5, 'No storyline']] as const) {
    expect(card(n).querySelector('.storyline-label')!.textContent).toContain(name);
  }
  for (const item of within(panel()).getAllByRole('listitem')) {
    expect(item.querySelector('.storyline-swatch')).not.toBeNull();
    expect(item.querySelector<HTMLInputElement>('input.storyline-name')!.value).not.toBe('');
  }
});
