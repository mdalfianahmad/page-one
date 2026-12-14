// Keeps the editor document true to the model's rules after every change:
// - a line the writer edits loses its original block (so its `src` is not written again);
// - a new or duplicated line gets a fresh id (a split or paste never shares an id);
// - text in Scene Heading, Shot, Character, and Transition is stored in upper case once edited
//   (text read from a file is only shown in capitals, by CSS, until its line is edited).
import { closeHistory, isHistoryTransaction } from 'prosemirror-history';
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { newId } from '../../core/model';
import { CLOSE_AFTER } from './history';
import { schema, type ElementAttrs } from './schema';
import { UPPER_CASE_ELEMENTS } from './transitions';

/** Ranges of the final document touched by these transactions. */
function touchedRanges(trs: readonly Transaction[]): [number, number][] {
  const ranges: [number, number][] = [];
  trs.forEach((tr, t) => {
    tr.steps.forEach((step, i) => {
      const rest = [tr.mapping.slice(i + 1), ...trs.slice(t + 1).map((x) => x.mapping)];
      const add = (from: number, to: number) => {
        for (const m of rest) {
          from = m.map(from, -1);
          to = m.map(to, 1);
        }
        ranges.push([from, Math.max(from, to)]);
      };
      let mapped = false;
      step.getMap().forEach((_os, _oe, ns, ne) => {
        mapped = true;
        add(ns, ne);
      });
      // Mark and attribute steps change no positions, so their maps are empty: use their own range.
      const s = step as unknown as { from?: number; to?: number; pos?: number };
      if (!mapped && typeof s.from === 'number' && typeof s.to === 'number') add(s.from, s.to);
      else if (!mapped && typeof s.pos === 'number') add(s.pos, s.pos + 1);
    });
  });
  return ranges;
}

function upperEdits(node: PMNode, pos: number): { from: number; to: number; text: string; node: PMNode }[] {
  const edits: { from: number; to: number; text: string; node: PMNode }[] = [];
  node.forEach((child, offset) => {
    const text = child.text ?? '';
    const upper = text.toUpperCase();
    if (upper === text) return;
    let a = 0;
    while (a < text.length && text[a] === upper[a]) a++;
    let b = 0;
    while (b < text.length - a && text[text.length - 1 - b] === upper[upper.length - 1 - b]) b++;
    const start = pos + 1 + offset;
    edits.push({ from: start + a, to: start + text.length - b, text: upper.slice(a, upper.length - b), node: child });
  });
  return edits;
}

function fix(trs: readonly Transaction[], state: EditorState): Transaction | null {
  if (!trs.some((tr) => tr.docChanged) || trs.some((tr) => isHistoryTransaction(tr))) return null;
  const doc = state.doc;
  const touched = new Map<number, PMNode>();
  for (const [from, to] of touchedRanges(trs)) {
    const a = Math.max(0, Math.min(from, doc.content.size));
    const b = Math.max(a, Math.min(to, doc.content.size));
    doc.nodesBetween(a, b === a ? Math.min(a + 1, doc.content.size) : b, (node, pos) => {
      if (node.type === schema.nodes.element) touched.set(pos, node);
      return false;
    });
  }
  if (touched.size === 0) return null;
  const tr = state.tr;
  const seen = new Set<string>();
  const edits: { from: number; to: number; text: string; node: PMNode }[] = [];
  for (const [pos, node] of [...touched].sort((x, y) => x[0] - y[0])) {
    const a = node.attrs as ElementAttrs;
    const next: ElementAttrs = { ...a };
    if (a.id == null || seen.has(a.id)) {
      next.id = newId();
      next.summary = null;
      next.storyline = null;
      next.fixed = false;
    }
    next.block = null;
    seen.add(next.id!);
    if (next.id !== a.id || a.block !== null) tr.setNodeMarkup(pos, null, next);
    if (UPPER_CASE_ELEMENTS.has(a.type)) edits.push(...upperEdits(node, pos));
  }
  const sel = state.selection;
  let sameLength = true;
  for (const e of edits.sort((x, y) => y.from - x.from)) {
    if (e.to - e.from !== e.text.length) sameLength = false;
    tr.replaceWith(e.from, e.to, schema.text(e.text, e.node.marks));
  }
  if (edits.length && sameLength && sel instanceof TextSelection) tr.setSelection(TextSelection.create(tr.doc, sel.anchor, sel.head));
  if (!tr.docChanged) return null;
  if (trs.some((t) => t.getMeta('addToHistory') === false)) tr.setMeta('addToHistory', false);
  return tr;
}

export const integrityPlugin = new Plugin({ appendTransaction: (trs, _old, state) => fix(trs, state) });

/** After a transaction marked CLOSE_AFTER, closes the history so the next change is its own undo step. */
export const closeAfterPlugin = new Plugin({
  appendTransaction: (trs, _old, state) => (trs.some((t) => t.getMeta(CLOSE_AFTER)) ? closeHistory(state.tr) : null),
});
