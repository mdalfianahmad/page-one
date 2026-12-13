// The line diff for a body preview (US-105-AC1): pure, on the paragraph LCS the sync module already uses.
import { lcsPairs } from '../../../core/sync/lcs';

export interface DiffLine {
  op: 'same' | 'add' | 'del';
  text: string;
}

/** Lines of `text`; a final line break ends the last line rather than starting an empty one. */
function lines(text: string): string[] {
  if (text === '') return [];
  const out = text.split(/\r?\n/);
  if (out[out.length - 1] === '') out.pop();
  return out;
}

/** Kept lines in order; in each changed stretch, the removed lines come before the added ones. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = lines(before);
  const b = lines(after);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...lcsPairs(a, b), [a.length, b.length] as [number, number]]) {
    for (; i < pi; i += 1) out.push({ op: 'del', text: a[i]! });
    for (; j < pj; j += 1) out.push({ op: 'add', text: b[j]! });
    if (pi < a.length) out.push({ op: 'same', text: a[pi]! });
    i = pi + 1;
    j = pj + 1;
  }
  return out;
}

/** The line as shown: "+ " added, "− " (U+2212) removed, two spaces kept. Never colour alone. */
export const prefixed = (l: DiffLine): string => `${l.op === 'add' ? '+' : l.op === 'del' ? '−' : ' '} ${l.text}`;
