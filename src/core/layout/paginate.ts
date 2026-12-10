// Page breaking (PRD: Page layout → Page break rules). Greedy fill to the last legal break that fits.
import type { LayoutLine, LayoutPage, Span } from '../model';
import { COLUMNS, type LaidElement } from './elements';

/** A place in the element stream: the next line to place is line `line` of element `el`. */
export interface Pos {
  el: number;
  line: number;
}

export interface PageState {
  /** Where the page starts. */
  start: Pos;
  /** Highest element index read while deciding this page; a change above it cannot change the page. */
  touched: number;
}

const SPLITTABLE = new Set(['dialog', 'action', 'text']);
const KEEP_WITH_NEXT = new Set(['scene_heading', 'shot', 'character', 'parenthetical']);
const MORE = '(MORE)';
const CONTD = " (CONT'D)";

/** Text of a character cue for its (CONT'D) line. */
function cueName(el: LaidElement): string {
  return el.lines.map((l) => l.text).join(' ').trim();
}

function inSpeech(els: LaidElement[], p: Pos): boolean {
  const el = els[p.el]!;
  return el.speech !== null && (p.line > 0 || el.speech < p.el);
}

/** Is a break just before `p` allowed by the rules? */
function legal(els: LaidElement[], p: Pos): boolean {
  const el = els[p.el]!;
  if (p.line > 0) return SPLITTABLE.has(el.type) && p.line >= 2 && el.lines.length - p.line >= 2;
  return !KEEP_WITH_NEXT.has(els[p.el - 1]!.type);
}

function next(els: LaidElement[], p: Pos): Pos {
  return p.line + 1 < els[p.el]!.lines.length ? { el: p.el, line: p.line + 1 } : { el: p.el + 1, line: 0 };
}

const textLine = (blockId: string, kind: 'more' | 'contd', text: string): LayoutLine => ({
  blockId,
  kind,
  col: COLUMNS.character.col,
  text,
  spans: [{ text } satisfies Span],
});

/**
 * Decide one page starting at `start`. Returns where the next page starts (el === els.length at the end)
 * and the highest element index read.
 */
function decide(els: LaidElement[], start: Pos, cap: number): { end: Pos; touched: number } {
  let touched = start.el;
  let used = inSpeech(els, start) ? 1 : 0;
  let p = start;
  let lastLegal: Pos | null = null;
  let lastFit: Pos | null = null;
  for (;;) {
    const el = els[p.el]!;
    touched = Math.max(touched, p.el);
    const cost = 1 + (p.line === 0 && p !== start && el.blankBefore ? 1 : 0);
    if (used + cost > cap) break;
    used += cost;
    p = next(els, p);
    if (p.el >= els.length) return { end: p, touched: els.length };
    touched = Math.max(touched, p.el);
    if (used + (inSpeech(els, p) ? 1 : 0) <= cap) {
      lastFit = p;
      if (legal(els, p)) lastLegal = p;
    }
  }
  // When no break satisfies the rules, fill the page as far as it goes (decision recorded in notes/W-B.md).
  return { end: lastLegal ?? lastFit ?? next(els, start), touched };
}

/** Lines of the page from `start` up to (not including) `end`. */
function render(els: LaidElement[], start: Pos, end: Pos): LayoutLine[] {
  const lines: LayoutLine[] = [];
  if (inSpeech(els, start)) {
    const cue = els[els[start.el]!.speech!]!;
    lines.push(textLine(cue.blockId, 'contd', cueName(cue) + CONTD));
  }
  let p = start;
  while (p.el < end.el || (p.el === end.el && p.line < end.line)) {
    const el = els[p.el]!;
    if (p.line === 0 && p !== start && el.blankBefore) lines.push({ blockId: null, kind: 'blank', col: 0, text: '', spans: [] });
    const l = el.lines[p.line]!;
    lines.push({ blockId: el.blockId, kind: el.type, col: el.cols[p.line]!, text: l.text, spans: l.spans });
    p = next(els, p);
  }
  if (end.el < els.length && inSpeech(els, end)) lines.push(textLine(els[els[end.el]!.speech!]!.blockId, 'more', MORE));
  return lines;
}

/** Paginate `els` from `from`, appending to `pages` and `states` (page numbers continue from `pages`). */
export function paginate(els: LaidElement[], cap: number, from: Pos, pages: LayoutPage[], states: PageState[]): void {
  let start = from;
  while (start.el < els.length) {
    const { end, touched } = decide(els, start, cap);
    pages.push({ number: pages.length + 1, lines: render(els, start, end) });
    states.push({ start, touched });
    start = end;
  }
  if (pages.length === 0) {
    pages.push({ number: 1, lines: [] });
    states.push({ start, touched: 0 });
  }
}
