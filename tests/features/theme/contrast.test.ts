// US-064-AC2: body text contrast in every theme, computed from the tokens as DESIGN.md defines them and
// as the stylesheets apply them (light, dark, and match-system in both operating system modes).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const root = join(__dirname, '../../..');
const file = (path: string) => readFileSync(join(root, path), 'utf8');

type Tokens = Record<string, string>;

/** The token table in DESIGN.md: name -> [light, dark]. */
function designTokens(): { light: Tokens; dark: Tokens } {
  const light: Tokens = {};
  const dark: Tokens = {};
  for (const m of file('DESIGN.md').matchAll(/^\| `--([a-z]+)` \| `(#[0-9A-Fa-f]{6})` \| `(#[0-9A-Fa-f]{6})` \|/gm)) {
    light[m[1]!] = m[2]!.toLowerCase();
    dark[m[1]!] = m[3]!.toLowerCase();
  }
  return { light, dark };
}

/** Custom properties declared in the first rule whose selector starts at `selector`. */
function block(css: string, selector: string): Tokens {
  const at = css.indexOf(selector);
  if (at < 0) throw new Error(`no rule ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  const out: Tokens = {};
  for (const m of body.matchAll(/--([a-z]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]!] = m[2]!.toLowerCase();
  return out;
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

/** Text token on the surface it is used on (DESIGN.md "Use" column). */
const BODY_TEXT: [string, string][] = [
  ['text', 'bg'], ['text', 'chrome'], ['text', 'panel'], ['text', 'page'],
  ['muted', 'bg'], ['muted', 'chrome'], ['muted', 'panel'], ['muted', 'page'],
  ['ink', 'page'], ['ink', 'slug'],
  ['on', 'accent'], ['accent', 'soft'], ['accent', 'chrome'],
];

test('US-064-AC2: in light, dark, and match-system (both modes), body text meets 4.5:1 against its background, from the DESIGN.md tokens the stylesheets apply', () => {
  const design = designTokens();
  expect(Object.keys(design.light)).toHaveLength(12);
  const app = file('src/app/app.css');
  const theme = file('src/features/theme/theme.css');
  const media = theme.slice(theme.indexOf('@media (prefers-color-scheme: dark)'));
  const applied: Record<string, Tokens> = {
    light: block(app, ':root {'),
    dark: block(app, ":root[data-theme='dark']"),
    'system, light mode': block(app, ':root {'),
    'system, dark mode': block(media, ":root[data-theme='system']"),
  };
  for (const [name, tokens] of Object.entries(applied)) {
    const want = name.endsWith('dark') || name.endsWith('dark mode') ? design.dark : design.light;
    expect(tokens, name).toEqual(want);
    for (const [fg, bg] of BODY_TEXT) {
      expect(contrast(tokens[fg]!, tokens[bg]!), `${name}: --${fg} on --${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
