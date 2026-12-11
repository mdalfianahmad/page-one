// US-058-AC5: DESIGN.md's storyline colour table states the colours the app uses, per theme, with the
// contrast ratios it quotes. S10 changed light colour 2 and dark colours 4 and 6 for 3:1 on the card.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { STORYLINE_COLOURS } from '../../../src/features/storylines/colours';

const root = join(__dirname, '../../..');
const design = readFileSync(join(root, 'DESIGN.md'), 'utf8');
const token = (name: string, theme: 'light' | 'dark') => {
  const row = new RegExp(`^\\| \`--${name}\` \\| \`(#[0-9A-Fa-f]{6})\` \\| \`(#[0-9A-Fa-f]{6})\``, 'm').exec(design)!;
  return theme === 'light' ? row[1]! : row[2]!;
};
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

/** Rows of the storyline table: | n | light fill | light text | ratio | ratio | dark fill | dark text | ratio | ratio | */
function rows() {
  const start = design.indexOf('Storyline colours');
  expect(start).toBeGreaterThan(-1);
  const table = design.slice(start, design.indexOf('\n\n', design.indexOf('|', start)));
  return [...table.matchAll(/^\| (\d) \|(.*)\|$/gm)].map((m) => m[2]!.split('|').map((s) => s.trim().replace(/`/g, '')));
}

test('US-058-AC5: DESIGN.md lists the storyline colours the app uses in each theme, with their contrast ratios', () => {
  const r = rows();
  expect(r).toHaveLength(6);
  r.forEach((cells, i) => {
    const [lFill, lText, lCard, lOnFill, dFill, dText, dCard, dOnFill] = cells;
    const light = STORYLINE_COLOURS.light[i]!;
    const dark = STORYLINE_COLOURS.dark[i]!;
    expect([lFill, lText, dFill, dText]).toEqual([light.fill, light.text, dark.fill, dark.text]);
    expect(lCard).toBe(`${contrast(light.fill, token('page', 'light')).toFixed(2)}:1`);
    expect(lOnFill).toBe(`${contrast(light.fill, light.text).toFixed(2)}:1`);
    expect(dCard).toBe(`${contrast(dark.fill, token('page', 'dark')).toFixed(2)}:1`);
    expect(dOnFill).toBe(`${contrast(dark.fill, dark.text).toFixed(2)}:1`);
  });
});
