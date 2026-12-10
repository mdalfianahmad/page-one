// The Outline's edits. Each is one change of the script's editor document, made as one undo step
// through applyAsOneStep, so the Outline and the Script view share one document and one history.
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { beat as newBeat, type BeatBlock, type Block, type BlockId } from '../../core/model';
import { applyAsOneStep } from '../editor';
import { schema } from '../editor/schema';
import { template } from '../templates';

/** The title a beat gets when the writer adds one. */
export const NEW_BEAT_TITLE = 'New beat';

const blockOf = (node: PMNode): Block | null => (node.type === schema.nodes.opaque ? (node.attrs.block as Block | null) : null);
const beatNode = (block: BeatBlock) => schema.nodes.opaque.create({ block });

/** US-056-AC3: adds a template's beats after everything in the script; no line moves. Free adds one beat to name. */
export function applyTemplate(view: EditorView, templateId: string): void {
  const titles = template(templateId).beats;
  const nodes = (titles.length ? titles : [NEW_BEAT_TITLE]).map((t) => beatNode(newBeat(t)));
  applyAsOneStep(view, (tr) => tr.insert(view.state.doc.content.size, nodes));
}

export { blockOf, type BlockId };
