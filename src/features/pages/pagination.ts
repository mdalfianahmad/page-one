// Pagination of the editor's document: the layout engine's pages, and where each page break sits in the editor.
// Re-layout after an edit uses the engine's incremental path from the first changed block (src/core/layout).
// Zoom never reaches this file: the only inputs are the editor document and the paper size.
import type { Node as PMNode } from 'prosemirror-model';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { layout, pageNumberLabel, relayout } from '../../core/layout';
import { plainText, type Block, type Doc, type LayoutResult, type Paper } from '../../core/model';
import { toModel } from '../editor';

/** One page break in the editor: drawn before the first line of `page`. */
export interface PageBreak {
  page: number;
  /** Editor position of the marker: before a line, or inside a line the page splits. */
  pos: number;
  /** True when the marker sits between lines; false when it splits a line's text. */
  between: boolean;
  /** Block id and character offset of the first line on the page. */
  at: string;
  /** The previous page ends with a `(MORE)` line. */
  more: boolean;
  /** The page starts with a `NAME (CONT'D)` line: its text. */
  contd: string | null;
}

export interface Pagination {
  readonly paper: Paper;
  readonly result: LayoutResult;
  readonly breaks: readonly PageBreak[];
  readonly decorations: DecorationSet;
  /** The page holding editor position `pos`. */
  pageAt(pos: number): number;
}

const EMPTY: Omit<Doc, 'blocks' | 'paper'> = { titlePage: [], scratchpad: '', eol: '\n', diagnostics: [] };

/** One model block per editor node, the same object for the same (unchanged) node, so re-layout can start late. */
const blockCache = new WeakMap<PMNode, Block | null>();
function blockOf(node: PMNode, top: PMNode): Block | null {
  let b = blockCache.get(node);
  if (b === undefined) {
    b = toModel(top.type.create(null, [node]), { ...EMPTY, blocks: [], paper: null }).blocks[0] ?? null;
    blockCache.set(node, b);
  }
  return b;
}

const textOf = (b: Block): string => (b.kind === 'element' ? plainText(b) : b.kind === 'raw' ? b.text : '');

function markerDom(br: PageBreak): HTMLElement {
  const el = document.createElement(br.between ? 'div' : 'span');
  el.className = 'page-break';
  el.setAttribute('contenteditable', 'false');
  el.dataset.page = String(br.page);
  el.dataset.at = br.at;
  el.setAttribute('role', 'separator');
  el.setAttribute('aria-label', `Page ${br.page}`);
  const part = (cls: string, text: string) => {
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    el.append(s);
  };
  if (br.more) part('page-more', '(MORE)');
  part('page-gap', '');
  part('page-number', pageNumberLabel({ number: br.page, lines: [] })?.text ?? '');
  if (br.contd) part('page-contd', br.contd);
  return el;
}

function build(doc: PMNode, paper: Paper, result: LayoutResult): Pagination {
  const nodeAt = new Map<string, { pos: number; node: PMNode }>();
  const blockById = new Map<string, Block>();
  const order: (string | null)[] = [];
  doc.forEach((node, offset) => {
    const b = blockOf(node, doc);
    order.push(b ? b.id : null);
    if (!b) return;
    nodeAt.set(b.id, { pos: offset, node });
    blockById.set(b.id, b);
  });

  // Where each page's lines start inside their block, in reading order.
  const cursor = new Map<string, number>();
  const starts = new Map<string, { page: number; offset: number }[]>();
  const breaks: PageBreak[] = [];
  result.pages.forEach((page, p) => {
    let first: { id: string; offset: number } | null = null;
    for (const line of page.lines) {
      if (line.kind === 'blank' || line.kind === 'more' || line.kind === 'contd' || !line.blockId) continue;
      const block = blockById.get(line.blockId);
      const text = block ? textOf(block) : '';
      const from = cursor.get(line.blockId) ?? 0;
      const found = text.indexOf(line.text, from);
      const offset = found < 0 ? from : found;
      cursor.set(line.blockId, found < 0 ? from : found + line.text.length);
      const list = starts.get(line.blockId) ?? [];
      if (!list.length || list[list.length - 1]!.page !== page.number) list.push({ page: page.number, offset });
      starts.set(line.blockId, list);
      first ??= { id: line.blockId, offset };
    }
    if (p === 0 || !first) return;
    const at = nodeAt.get(first.id);
    if (!at) return;
    const inside = first.offset > 0 && at.node.isTextblock;
    const contd = page.lines.find((l) => l.kind === 'contd');
    breaks.push({
      page: page.number,
      pos: inside ? at.pos + 1 + first.offset : at.pos,
      between: !inside,
      at: `${first.id}:${first.offset}`,
      more: result.pages[p - 1]!.lines.at(-1)?.kind === 'more',
      contd: contd ? contd.text : null,
    });
  });

  const decorations = DecorationSet.create(
    doc,
    breaks.map((br) =>
      Decoration.widget(br.pos, () => markerDom(br), {
        side: -1,
        marks: [],
        ignoreSelection: true,
        stopEvent: () => true,
        key: `page-${br.page}-${br.between ? 'b' : 'i'}-${br.more ? 'm' : ''}-${br.contd ?? ''}`,
      }),
    ),
  );

  function pageAt(pos: number): number {
    const index = doc.resolve(Math.max(0, Math.min(pos, doc.content.size))).index(0);
    const offsetIn = (i: number) => {
      const at = nodeAt.get(order[i] ?? '');
      return at ? pos - at.pos - 1 : 0;
    };
    const own = starts.get(order[index] ?? '');
    if (own) {
      let page = own[0]!.page;
      for (const s of own) if (s.offset <= offsetIn(index)) page = s.page;
      return page;
    }
    for (let i = index - 1; i >= 0; i--) {
      const s = starts.get(order[i] ?? '');
      if (s) return s[s.length - 1]!.page;
    }
    for (let i = index + 1; i < order.length; i++) {
      const s = starts.get(order[i] ?? '');
      if (s) return s[0]!.page;
    }
    return 1;
  }

  return { paper, result, breaks, decorations, pageAt };
}

export interface PaginationCache {
  /** The pagination of `doc` on `paper`; the same object again while neither changes. */
  for(doc: PMNode, paper: Paper): Pagination;
  /** Block index the last re-layout started from (the incremental path); null after a full layout. */
  readonly lastFrom: number | null;
}

export function createPagination(): PaginationCache {
  let last: { doc: PMNode; paper: Paper; blocks: Block[]; pagination: Pagination } | null = null;
  let lastFrom: number | null = null;
  return {
    get lastFrom() {
      return lastFrom;
    },
    for(doc, paper) {
      if (last && last.doc === doc && last.paper === paper) return last.pagination;
      const blocks: Block[] = [];
      doc.forEach((node) => {
        const b = blockOf(node, doc);
        if (b) blocks.push(b);
      });
      const model: Doc = { ...EMPTY, blocks, paper };
      let result: LayoutResult;
      if (last && last.paper === paper) {
        let from = 0;
        while (from < blocks.length && from < last.blocks.length && blocks[from] === last.blocks[from]) from += 1;
        if (from === blocks.length && from === last.blocks.length) result = last.pagination.result;
        else result = relayout(last.pagination.result, model, { paper }, from);
        lastFrom = from;
      } else {
        result = layout(model, { paper });
        lastFrom = null;
      }
      // An unchanged script (a change that kept every line, such as a paper choice being recorded) keeps its markers.
      const pagination = result === last?.pagination.result && last.doc.eq(doc) ? last.pagination : build(doc, paper, result);
      last = { doc, paper, blocks, pagination };
      return pagination;
    },
  };
}
