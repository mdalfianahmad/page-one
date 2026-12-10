import type { LayoutLine, LayoutPage, LayoutResult } from '../../../src/core/model';

/** `n` code points of plain words separated by single spaces, never ending or starting with a space. */
export function words(n: number, seed = 0): string {
  const vocab = ['rain', 'glass', 'night', 'diner', 'coffee', 'neon', 'quiet', 'door', 'street', 'light', 'echo'];
  let out = '';
  let i = seed;
  while (out.length < n) {
    out += (out ? ' ' : '') + vocab[i % vocab.length];
    i += 1;
  }
  out = out.slice(0, n);
  if (out.endsWith(' ')) out = `${out.slice(0, -1)}s`;
  return out;
}

/** `kind@col:text` for compact comparisons. */
export const view = (l: LayoutLine): string => `${l.kind}@${l.col}:${l.text}`;

export const allLines = (pages: LayoutPage[]): LayoutLine[] => pages.flatMap((p) => p.lines);

/** Non-blank lines of a layout. */
export const bodyLines = (r: LayoutResult): LayoutLine[] => allLines(r.pages).filter((l) => l.kind !== 'blank');
