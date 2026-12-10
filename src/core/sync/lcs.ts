// Longest common subsequence on paragraph keys, and a similarity alignment used to pair edited paragraphs.

/** Index pairs [i, j] with a[i] === b[j], strictly increasing in both, of maximum length. Deterministic. */
export function lcsPairs(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre += 1;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf += 1;

  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < pre; i += 1) pairs.push([i, i]);

  const n = a.length - pre - suf;
  const m = b.length - pre - suf;
  if (n > 0 && m > 0) {
    const w = m + 1;
    const table = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        table[i * w + j] =
          a[pre + i] === b[pre + j]
            ? table[(i + 1) * w + j + 1]! + 1
            : Math.max(table[(i + 1) * w + j]!, table[i * w + j + 1]!);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[pre + i] === b[pre + j]) {
        pairs.push([pre + i, pre + j]);
        i += 1;
        j += 1;
      } else if (table[(i + 1) * w + j]! >= table[i * w + j + 1]!) i += 1;
      else j += 1;
    }
  }
  for (let k = suf; k > 0; k -= 1) pairs.push([a.length - k, b.length - k]);
  return pairs;
}

/** Above this many cells the similarity alignment pairs by position instead (bounded memory). */
const MAX_ALIGN_CELLS = 250_000;

function similarity(x: string, y: string): number {
  const xs = x.split('\n');
  const ys = new Set(y.split('\n'));
  let shared = 0;
  for (const l of xs) if (ys.has(l)) shared += 1;
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p += 1;
  let s = 0;
  while (s < x.length - p && s < y.length - p && x[x.length - 1 - s] === y[y.length - 1 - s]) s += 1;
  const longest = Math.max(x.length, y.length, 1);
  return shared + (p + s) / longest;
}

/**
 * Pairs removed base paragraphs with added side paragraphs in order, preferring similar ones and,
 * among equals, more pairs. Returns, for each side paragraph, the index of its base paragraph or -1.
 */
export function pairEdits(base: readonly string[], side: readonly string[]): number[] {
  const n = base.length;
  const m = side.length;
  const result: number[] = new Array<number>(m).fill(-1);
  if (n * m > MAX_ALIGN_CELLS) {
    // A rewrite this large is paired by position; every paragraph is still accounted for.
    for (let k = 0; k < Math.min(n, m); k += 1) result[k] = k;
    return result;
  }
  const SCALE = 1024;
  const w = m + 1;
  const score = new Float64Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const pair = score[(i + 1) * w + j + 1]! + similarity(base[i]!, side[j]!) * SCALE + 1;
      score[i * w + j] = Math.max(pair, score[(i + 1) * w + j]!, score[i * w + j + 1]!);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const pair = score[(i + 1) * w + j + 1]! + similarity(base[i]!, side[j]!) * SCALE + 1;
    if (score[i * w + j] === pair) {
      result[j] = i;
      i += 1;
      j += 1;
    } else if (score[i * w + j] === score[(i + 1) * w + j]) i += 1;
    else j += 1;
  }
  return result;
}
