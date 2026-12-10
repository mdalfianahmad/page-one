// Page layout engine (PRD: Page layout; CONTRACTS.md: Layout). A pure function of the document and paper size:
// no DOM, no measurement, no locale. Widths are counted in code points.
import { LINES_PER_PAGE } from '../constants';
import type { Doc, LayoutOptions, LayoutPage, LayoutResult, Paper } from '../model';
import { appendElements, RIGHT_EDGE, type LaidElement } from './elements';
import { paginate, type PageState } from './paginate';

export { COLUMNS } from './elements';

/** What a later incremental re-layout needs; kept beside the result, never in it, so the JSON is unchanged. */
interface Memo {
  paper: Paper;
  /** Number of blocks in the laid-out document, and the element count after each block. */
  elementsAfterBlock: number[];
  els: LaidElement[];
  states: PageState[];
}

const memos = new WeakMap<LayoutResult, Memo>();

function elementsAfterBlock(doc: Doc, els: LaidElement[], fromBlock: number, out: number[]): void {
  for (let i = fromBlock; i < doc.blocks.length; i += 1) {
    appendElements(els, [doc.blocks[i]!]);
    out.push(els.length);
  }
}

function finish(paper: Paper, els: LaidElement[], counts: number[], pages: LayoutPage[], states: PageState[]): LayoutResult {
  const result: LayoutResult = { pages };
  memos.set(result, { paper, elementsAfterBlock: counts, els, states });
  return result;
}

/** Lay out a whole document: `{pages: [{number, lines}]}` (CONTRACTS.md: Layout). */
export function layout(doc: Doc, options: LayoutOptions): LayoutResult {
  const els: LaidElement[] = [];
  const counts: number[] = [];
  elementsAfterBlock(doc, els, 0, counts);
  const pages: LayoutPage[] = [];
  const states: PageState[] = [];
  paginate(els, LINES_PER_PAGE[options.paper], { el: 0, line: 0 }, pages, states);
  return finish(options.paper, els, counts, pages, states);
}

/**
 * Incremental re-layout. `previous` is the result of `layout` (or `relayout`) for an earlier version of the
 * document whose blocks before index `fromBlock` are the same objects, unchanged, as in `doc`. Pages that only
 * read elements of those blocks are kept; the rest are laid out again. The result equals `layout(doc, options)`.
 */
export function relayout(previous: LayoutResult, doc: Doc, options: LayoutOptions, fromBlock: number): LayoutResult {
  const memo = memos.get(previous);
  if (!memo || memo.paper !== options.paper || fromBlock <= 0 || fromBlock > memo.elementsAfterBlock.length) {
    return layout(doc, options);
  }
  const keepEls = memo.elementsAfterBlock[fromBlock - 1]!;
  const els = memo.els.slice(0, keepEls);
  const counts = memo.elementsAfterBlock.slice(0, fromBlock);
  elementsAfterBlock(doc, els, fromBlock, counts);

  let keepPages = 0;
  while (keepPages < memo.states.length && memo.states[keepPages]!.touched < keepEls) keepPages += 1;
  // A kept page that ended the document cannot be kept when elements now follow it.
  const pages = previous.pages.slice(0, keepPages);
  const states = memo.states.slice(0, keepPages);
  const from = keepPages < memo.states.length ? memo.states[keepPages]!.start : { el: keepEls, line: 0 };
  paginate(els, LINES_PER_PAGE[options.paper], from, pages, states);
  return finish(options.paper, els, counts, pages, states);
}

/** The page number shown at top right: none on page 1, `2.` and so on after, ending at the body's right edge. */
export function pageNumberLabel(page: LayoutPage): { text: string; col: number } | null {
  if (page.number <= 1) return null;
  const text = `${page.number}.`;
  return { text, col: RIGHT_EDGE - text.length };
}
