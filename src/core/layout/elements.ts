// Blocks to laid-out elements: the column table and the blank-line rules (PRD: Page layout).
import type { Block, BlockId, ElementType, Span } from '../model';
import { wrapSpans, type WrappedLine } from './wrap';

/** Left margin (characters from the page edge) and characters per line for each element type. */
export const COLUMNS: Readonly<Record<ElementType, { col: number; width: number }>> = {
  scene_heading: { col: 15, width: 60 },
  action: { col: 15, width: 60 },
  shot: { col: 15, width: 60 },
  text: { col: 15, width: 60 },
  character: { col: 35, width: 40 },
  dialog: { col: 25, width: 35 },
  parenthetical: { col: 30, width: 30 },
  transition: { col: 15, width: 60 },
};

/** Right edge of the 60-column body (margin 15 + 60): transitions and page numbers end here. */
export const RIGHT_EDGE = 75;

export interface LaidElement {
  blockId: BlockId;
  type: ElementType;
  lines: WrappedLine[];
  /** Columns of each line (a transition's lines are right-aligned). */
  cols: number[];
  /** One blank line precedes this element unless it is first on a page. */
  blankBefore: boolean;
  /** For a parenthetical or dialog inside a speech: index of its character element; otherwise null. */
  speech: number | null;
}

function lineCols(type: ElementType, lines: WrappedLine[]): number[] {
  const { col } = COLUMNS[type];
  if (type !== 'transition') return lines.map(() => col);
  return lines.map((l) => RIGHT_EDGE - [...l.text].length);
}

/**
 * Append the elements for `blocks` to `out`, continuing after the elements already in `out`.
 * Acts and beats produce nothing; a raw block is laid out as action lines of its text.
 */
export function appendElements(out: LaidElement[], blocks: readonly Block[]): void {
  for (const block of blocks) {
    let type: ElementType;
    let spans: Span[];
    if (block.kind === 'element') {
      type = block.type;
      spans = block.spans;
    } else if (block.kind === 'raw') {
      type = 'action';
      spans = block.text ? [{ text: block.text }] : [];
    } else continue;
    const prev = out.length ? out[out.length - 1]! : null;
    let speech: number | null = null;
    if ((type === 'dialog' || type === 'parenthetical') && prev) {
      if (prev.type === 'character') speech = out.length - 1;
      else if (prev.speech !== null) speech = prev.speech;
    }
    const lines = wrapSpans(spans, COLUMNS[type].width);
    out.push({ blockId: block.id, type, lines, cols: lineCols(type, lines), blankBefore: prev !== null && speech === null, speech });
  }
}
