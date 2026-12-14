// Applies the file's new content to the open editor as paragraph-level edits in ONE transaction
// (never a whole-document replace). Lines whose content did not change keep their node, so their
// block (id and original source) is untouched; only the runs that differ are replaced.
import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Block, Doc, Span } from '../../core/model';
import { lcsPairs } from '../../core/sync/lcs';
import { applyAsOneStep } from '../editor';
import { elementNode, spansOf } from '../editor/mapping';
import { schema } from '../editor/schema';

/** Spans in one comparable form: empty runs dropped, neighbours with the same emphasis joined. */
function spanKey(spans: Span[]): [string, boolean, boolean, boolean][] {
  const out: [string, boolean, boolean, boolean][] = [];
  for (const s of spans) {
    if (!s.text) continue;
    const last = out[out.length - 1];
    if (last && last[1] === !!s.bold && last[2] === !!s.italic && last[3] === !!s.underline) last[0] += s.text;
    else out.push([s.text, !!s.bold, !!s.italic, !!s.underline]);
  }
  return out;
}

/** What a block says, without its id or source bytes. */
export function blockKey(b: Block): string {
  switch (b.kind) {
    case 'element':
      return JSON.stringify(['e', b.type, spanKey(b.spans), b.summary ?? null, b.storyline ?? null, b.fixed === true]);
    case 'act':
      return JSON.stringify(['a', b.title]);
    case 'beat':
      return JSON.stringify(['b', b.title, b.description, b.done]);
    case 'raw':
      return JSON.stringify(['r', b.text, b.reason]);
  }
}

function nodeKey(node: PMNode): string | null {
  if (node.type !== schema.nodes.element) return blockKey(node.attrs.block as Block);
  if (node.content.size === 0) return null; // an empty line is never in the file: it stays where it is
  const a = node.attrs;
  return JSON.stringify(['e', a.type, spanKey(spansOf(node)), a.summary ?? null, a.storyline ?? null, a.fixed === true]);
}

const toNode = (b: Block): PMNode => (b.kind === 'element' ? elementNode(b) : schema.nodes.opaque.create({ block: b }));

/** The scrolling ancestor of the editor, if any. */
function scroller(view: EditorView): HTMLElement | null {
  for (let el = view.dom.parentElement; el; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY;
    if (o === 'auto' || o === 'scroll') return el;
  }
  return null;
}

/**
 * Replaces the editor's lines with `next`'s blocks, changing only the lines that differ.
 * Returns false when nothing differed (no transaction is made).
 */
export function applyOutside(view: EditorView, next: Doc): boolean {
  const old = view.state.doc;
  const oldIdx: number[] = []; // child index of each compared line
  const oldPos: number[] = []; // start position of every child
  const oldKeys: string[] = [];
  let pos = 0;
  old.forEach((node, offset, i) => {
    oldPos[i] = offset;
    const k = nodeKey(node);
    if (k !== null) {
      oldIdx.push(i);
      oldKeys.push(k);
    }
    pos = offset + node.nodeSize;
  });
  oldPos[old.childCount] = pos;
  const newKeys = next.blocks.map(blockKey);
  const pairs = lcsPairs(oldKeys, newKeys);
  if (pairs.length === oldKeys.length && pairs.length === newKeys.length) return false;

  // Hunks between matched lines: [old compared from, to) replaced by [new from, to).
  const hunks: { oa: number; ob: number; na: number; nb: number }[] = [];
  let pi = 0;
  let pj = 0;
  for (const [i, j] of [...pairs, [oldKeys.length, newKeys.length] as [number, number]]) {
    if (i > pi || j > pj) hunks.push({ oa: pi, ob: i, na: pj, nb: j });
    pi = i + 1;
    pj = j + 1;
  }

  const sel = view.state.selection;
  const cursorChild = sel.$head.index(0);
  const kept = new Set(pairs.map(([i]) => oldIdx[i]!));
  const survives = (child: number) => kept.has(child) || !oldIdx.includes(child);
  const at = (i: number) => oldPos[i]!;
  const idx = (i: number) => oldIdx[i]!;

  // Scroll anchor: the first surviving line at or below the top of the visible area.
  const box = scroller(view);
  let anchor: { child: number; top: number } | null = null;
  if (box) {
    const top = box.getBoundingClientRect().top;
    for (let c = 0; c < old.childCount && !anchor; c++) {
      const dom = view.nodeDOM(at(c)) as HTMLElement | null;
      if (!dom || !survives(c)) continue;
      const r = dom.getBoundingClientRect();
      if (r.bottom > top) anchor = { child: c, top: r.top };
    }
  }

  let mapping: ((p: number, assoc?: number) => number) | null = null;
  applyAsOneStep(view, (tr) => {
    // From the end, so earlier positions stay valid.
    for (const h of [...hunks].reverse()) {
      const nodes = next.blocks.slice(h.na, h.nb).map(toNode);
      let from: number;
      let to: number;
      if (h.ob > h.oa) {
        from = at(idx(h.oa));
        to = at(idx(h.ob - 1) + 1);
      } else {
        // A pure insertion: after the previous compared line, or at the start.
        from = h.oa > 0 ? at(idx(h.oa - 1) + 1) : 0;
        to = from;
      }
      tr.replaceWith(from, to, nodes);
    }
    if (!survives(cursorChild)) {
      // The cursor's line is gone: the nearest surviving element above, at its end.
      let target: Selection | null = null;
      for (let c = cursorChild - 1; c >= 0 && !target; c--) {
        if (!survives(c) || old.child(c).type !== schema.nodes.element) continue;
        const end = tr.mapping.map(at(c) + old.child(c).nodeSize - 1, -1);
        target = TextSelection.create(tr.doc, end);
      }
      tr.setSelection(target ?? Selection.atStart(tr.doc));
    } else if (sel instanceof NodeSelection) {
      tr.setSelection(NodeSelection.create(tr.doc, tr.mapping.map(sel.from)));
    }
    mapping = (p, assoc) => tr.mapping.map(p, assoc);
    return tr;
  });

  if (box && anchor && mapping) {
    const a: { child: number; top: number } = anchor;
    const map: (p: number, assoc?: number) => number = mapping;
    const dom = view.nodeDOM(map(at(a.child), 1)) as HTMLElement | null;
    if (dom) box.scrollTop += dom.getBoundingClientRect().top - a.top;
  }
  return true;
}
