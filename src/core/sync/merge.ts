// Three-way paragraph merge (US-097-AC1 to AC6). Theirs is the file on disk; ours is the app's text.
import { lcsPairs, pairEdits } from './lcs';
import { convertEol, eolOf, splitParagraphs, type Eol, type Paragraph } from './paragraphs';

export interface MergeConflict { ours: string }
export interface MergeResult { text: string; conflicts: MergeConflict[] }

/** How one side changed the base, paragraph by paragraph. */
interface SideEdits {
  paras: Paragraph[];
  /** For each base paragraph: the side paragraph it was kept as, or -1 when replaced. */
  kept: number[];
  /** For each replaced base paragraph: the side paragraphs that replace it (empty: deleted). */
  rep: number[][];
  /** For each gap g (before base paragraph g; g = n is the end): side paragraphs inserted there. */
  ins: number[][];
}

function sideEdits(base: Paragraph[], paras: Paragraph[]): SideEdits {
  const n = base.length;
  const kept = new Array<number>(n).fill(-1);
  const rep: number[][] = base.map(() => []);
  const ins: number[][] = Array.from({ length: n + 1 }, () => []);
  const pairs = lcsPairs(base.map((p) => p.key), paras.map((p) => p.key));
  for (const [b, s] of pairs) kept[b] = s;

  let b0 = 0;
  let s0 = 0;
  const regions: Array<[number, number, number, number]> = [];
  for (const [b, s] of pairs) {
    regions.push([b0, b, s0, s]);
    b0 = b + 1;
    s0 = s + 1;
  }
  regions.push([b0, n, s0, paras.length]);

  for (const [bStart, bEnd, sStart, sEnd] of regions) {
    if (sStart === sEnd) continue; // only deletions (rep stays empty) or nothing
    const added = Array.from({ length: sEnd - sStart }, (_, k) => sStart + k);
    if (bStart === bEnd) {
      ins[bStart]!.push(...added);
      continue;
    }
    const removedKeys = base.slice(bStart, bEnd).map((p) => p.key);
    const pairing = pairEdits(removedKeys, added.map((s) => paras[s]!.key));
    let owner = -1; // the base paragraph that the following unpaired additions follow
    added.forEach((s, k) => {
      const paired = pairing[k]!;
      if (paired >= 0) owner = bStart + paired;
      if (owner < 0) ins[bStart]!.push(s);
      else rep[owner]!.push(s);
    });
  }
  return { paras, kept, rep, ins };
}

interface Piece { para: Paragraph; from: 'ours' | 'theirs'; gapCount: number }

/** Removes from `list` the first item whose key equals `key`; reports whether one was found. */
function take(list: string[], key: string): boolean {
  const i = list.indexOf(key);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}

export function merge3(base: string, ours: string, theirs: string): MergeResult {
  const eol: Eol = eolOf(theirs) ?? eolOf(base) ?? eolOf(ours) ?? '\n';
  const b = splitParagraphs(base);
  const o = sideEdits(b, splitParagraphs(ours));
  const t = sideEdits(b, splitParagraphs(theirs));
  const pieces: Piece[] = [];
  const conflicts: MergeConflict[] = [];

  const tp = (i: number) => t.paras[i]!;
  const op = (i: number) => o.paras[i]!;
  const fromTheirs = (idx: number[]) => { for (const i of idx) pieces.push({ para: tp(i), from: 'theirs', gapCount: tp(i).gapCount }); };
  const fromOurs = (idx: number[]) => { for (const i of idx) pieces.push({ para: op(i), from: 'ours', gapCount: op(i).gapCount }); };
  const conflict = (i: number) => conflicts.push({ ours: op(i).body + op(i).gap });
  const keys = (side: SideEdits, idx: number[]) => idx.map((i) => side.paras[i]!.key);
  const mergeGap = (bg: number, og: number, tg: number) => (tg !== bg ? tg : og);

  for (let g = 0; g <= b.length; g += 1) {
    // Insertions at the same position: theirs first, then ours; an identical one appears once.
    const tIns = t.ins[g]!;
    fromTheirs(tIns);
    const theirKeys = keys(t, tIns);
    fromOurs(o.ins[g]!.filter((i) => !take(theirKeys, op(i).key)));
    if (g === b.length) break;

    const baseGap = b[g]!.gapCount;
    const ok = o.kept[g]!;
    const tk = t.kept[g]!;
    const oRep = o.rep[g]!;
    const tRep = t.rep[g]!;
    if (ok >= 0 && tk >= 0) {
      pieces.push({ para: tp(tk), from: 'theirs', gapCount: mergeGap(baseGap, op(ok).gapCount, tp(tk).gapCount) });
    } else if (ok >= 0) {
      fromTheirs(tRep); // only theirs changed (or deleted) it
    } else if (tk >= 0) {
      // Only ours changed (or deleted) it.
      const only = oRep.length === 1 ? op(oRep[0]!) : null;
      if (only) pieces.push({ para: only, from: 'ours', gapCount: mergeGap(baseGap, only.gapCount, tp(tk).gapCount) });
      else fromOurs(oRep);
    } else {
      // Both changed it. Theirs wins; any of our paragraphs not also in theirs goes to the conflict list.
      fromTheirs(tRep);
      const theirs2 = keys(t, tRep);
      for (const i of oRep) if (!take(theirs2, op(i).key)) conflict(i);
    }
  }
  return { text: render(pieces, eol), conflicts };
}

function render(pieces: Piece[], eol: Eol): string {
  let out = '';
  pieces.forEach((p, k) => {
    const last = k === pieces.length - 1;
    let text: string;
    if (p.from === 'theirs' && p.gapCount === p.para.gapCount) {
      text = p.para.body + p.para.gap; // unchanged bytes
    } else {
      let body = p.from === 'theirs' ? p.para.body : convertEol(p.para.body, eol);
      if (body !== '' && !body.endsWith('\n') && (p.gapCount > 0 || !last)) body += eol;
      const sameGap = p.gapCount === p.para.gapCount;
      text = body + (sameGap ? (p.from === 'theirs' ? p.para.gap : convertEol(p.para.gap, eol)) : eol.repeat(p.gapCount));
    }
    if (!last) {
      if (!text.endsWith('\n')) text += eol;
      // A paragraph that ended the file without a blank line needs one before the next paragraph.
      if (p.gapCount === 0 && p.para.body !== '') text += eol;
    }
    out += text;
  });
  return out;
}
