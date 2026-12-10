// Act break edits: each is one change of the script's editor document and one undo step. An act break
// is a level-1 section line; inserting or removing one moves no other line.
import type { EditorView } from 'prosemirror-view';
import { act as newAct, type Block, type BlockId } from '../../core/model';
import { applyAsOneStep } from '../editor';
import { schema } from '../editor/schema';

const blockAt = (view: EditorView, id: BlockId): { pos: number; size: number } | null => {
  let found: { pos: number; size: number } | null = null;
  view.state.doc.forEach((node, pos) => {
    const b = node.type === schema.nodes.opaque ? (node.attrs.block as Block | null) : null;
    if (!found && b?.id === id) found = { pos, size: node.nodeSize };
  });
  return found;
};

/** A one-line act title. */
export const actTitle = (title: string): string => title.replace(/[\r\n]+/g, ' ').trim();

/** US-059-AC2: a named act break directly above beat `beatId`. */
export function insertAct(view: EditorView, beatId: BlockId, title: string): void {
  const name = actTitle(title);
  const at = blockAt(view, beatId);
  if (!name || !at) return;
  applyAsOneStep(view, (tr) => tr.insert(at.pos, schema.nodes.opaque.create({ block: newAct(name) })));
}

/** US-059-AC3: removes the act line only; every beat and scene stays where it is. */
export function removeAct(view: EditorView, actId: BlockId): void {
  const at = blockAt(view, actId);
  if (!at) return;
  applyAsOneStep(view, (tr) => tr.delete(at.pos, at.pos + at.size));
}
