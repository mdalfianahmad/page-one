// Beats are hidden on the Script canvas (owner decision, PR #39), so a Script edit must never remove one
// unseen. Any edit whose range crossed a beat (a selection deleted with Backspace or Delete, typed over,
// cut, pasted over, or dragged away) gets the beat back, with its title, description, done flag and id,
// at the place where the deleted range collapsed: the text on both sides goes, the beat stays between.
// Exempt: undo and redo, and changes made outside the editor (the Outline's beat delete and move, scene
// moves, acts, outside file changes), which mark their transaction ALLOW_BEAT_REMOVAL (applyAsOneStep).
// Document loads build a new state and make no transaction.
import { Fragment, type Node as PMNode } from 'prosemirror-model';
import { isHistoryTransaction } from 'prosemirror-history';
import { Plugin, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { Mapping } from 'prosemirror-transform';
import { schema } from './schema';

/** Meta key: this transaction may remove beats (the Outline's own beat operations and other outside changes). */
export const ALLOW_BEAT_REMOVAL = 'pageone-allow-beat-removal';

interface TopBeat {
  id: string;
  node: PMNode;
  pos: number;
}

function topBeats(doc: PMNode): TopBeat[] {
  const out: TopBeat[] = [];
  doc.forEach((node, pos) => {
    const b = node.attrs.block as { kind?: string; id?: string } | null;
    if (node.type === schema.nodes.opaque && b?.kind === 'beat' && b.id) out.push({ id: b.id, node, pos });
  });
  return out;
}

function restore(trs: readonly Transaction[], oldState: EditorState, state: EditorState): Transaction | null {
  if (!trs.some((t) => t.docChanged)) return null;
  if (trs.some((t) => t.getMeta(ALLOW_BEAT_REMOVAL) || isHistoryTransaction(t))) return null;
  const present = new Set(topBeats(state.doc).map((b) => b.id));
  const old = oldState.doc;
  const lost = topBeats(old).filter((b) => !present.has(b.id));
  if (lost.length === 0) return null;

  const mapping = new Mapping();
  for (const t of trs) mapping.appendMapping(t.mapping);
  const presentIds = new Set<string>();
  state.doc.forEach((n) => {
    if (n.type === schema.nodes.element && n.attrs.id) presentIds.add(n.attrs.id as string);
  });

  // Group the lost beats by where their range collapsed; a run of beats goes back together, in order.
  // A position inside the deleted range maps (assoc 1) past any inserted text, so typed or pasted text
  // stays on the line where the selection started.
  const groups: { at: number; nodes: PMNode[]; oldEnd: number }[] = [];
  for (const b of lost) {
    const at = mapping.map(b.pos, 1);
    const last = groups[groups.length - 1];
    if (last && last.at === at) {
      last.nodes.push(b.node);
      last.oldEnd = b.pos + b.node.nodeSize;
    } else groups.push({ at, nodes: [b.node], oldEnd: b.pos + b.node.nodeSize });
  }

  const tr = state.tr;
  const splits: number[] = [];
  for (const g of [...groups].reverse()) {
    const $at = state.doc.resolve(g.at);
    let insertAt: number;
    if ($at.depth === 0) insertAt = g.at;
    else if ($at.parentOffset === 0) insertAt = $at.before(1);
    else if ($at.parentOffset === $at.parent.content.size) insertAt = $at.after(1);
    else {
      // Inside a joined line: split it again where the beats were. The part after takes the attributes
      // of the line that followed the beats (its type and, when that line is gone, its id).
      const next = old.resolve(Math.min(g.oldEnd, old.content.size)).nodeAfter;
      const attrs =
        next && next.type === schema.nodes.element
          ? { ...next.attrs, block: null, id: presentIds.has(next.attrs.id as string) ? null : next.attrs.id }
          : { ...$at.parent.attrs, block: null, id: null };
      tr.split(g.at, 1, [{ type: schema.nodes.element, attrs }]);
      insertAt = g.at + 1;
      splits.push(g.at);
    }
    tr.insert(insertAt, Fragment.fromArray(g.nodes));
  }

  // A caret at a split point stays at the end of the first line (where the writer was typing).
  const sel = state.selection;
  if (sel.empty && splits.includes(sel.head)) tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(sel.head, -1)));
  if (trs.some((t) => t.getMeta('addToHistory') === false)) tr.setMeta('addToHistory', false);
  return tr;
}

export const beatGuardPlugin = new Plugin({ appendTransaction: (trs, oldState, state) => restore(trs, oldState, state) });
