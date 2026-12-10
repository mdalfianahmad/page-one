// Storyline edits. Each is one change of the script's editor document and one undo step. A scene's
// storyline lives on its Scene Heading and is written as `[[storyline: Name]]` under it.
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import type { BlockId } from '../../core/model';
import { applyAsOneStep } from '../editor';
import { schema } from '../editor/schema';

/** A storyline name is one line with no brackets, so it reads back as written. */
export const cleanName = (name: string): string => name.replace(/[\r\n]+/g, ' ').replace(/[[\]]/g, '').trim();

function headings(doc: PMNode, match: (node: PMNode) => boolean): number[] {
  const out: number[] = [];
  doc.forEach((node, pos) => {
    if (node.type === schema.nodes.element && node.attrs.type === 'scene_heading' && match(node)) out.push(pos);
  });
  return out;
}

function setOn(view: EditorView, positions: number[], storyline: string | null): void {
  if (positions.length === 0) return;
  const doc = view.state.doc;
  applyAsOneStep(view, (tr) => {
    for (const pos of positions) tr.setNodeMarkup(pos, null, { ...doc.nodeAt(pos)!.attrs, storyline, block: null });
    return tr;
  });
}

/** US-058-AC2: the scene's one storyline, or none. */
export function setStoryline(view: EditorView, sceneId: BlockId, name: string | null): void {
  const next = name === null ? null : cleanName(name) || null;
  setOn(view, headings(view.state.doc, (n) => n.attrs.id === sceneId && (n.attrs.storyline ?? null) !== next), next);
}

/** US-058-AC1, AC3: renames a storyline on every scene that uses it, in one undo step. */
export function renameStoryline(view: EditorView, from: string, to: string): void {
  const next = cleanName(to);
  if (!next || next === from) return;
  setOn(view, headings(view.state.doc, (n) => n.attrs.storyline === from), next);
}

/** US-058-AC1, AC4: deletes a storyline: its note is taken off every scene, in one undo step; the scenes stay. */
export function deleteStoryline(view: EditorView, name: string): void {
  setOn(view, headings(view.state.doc, (n) => n.attrs.storyline === name), null);
}
