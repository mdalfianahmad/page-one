// The Outline's edits. Each is one change of the script's editor document, made as one undo step
// through applyAsOneStep, so the Outline and the Script view share one document and one history.
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { beat as newBeat, newId, type BeatBlock, type Block, type BlockId } from '../../core/model';
import { applyAsOneStep, redoScript, undoScript } from '../editor';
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

interface Top {
  node: PMNode;
  pos: number;
  block: Block | null;
}

function tops(doc: PMNode): Top[] {
  const out: Top[] = [];
  doc.forEach((node, pos) => out.push({ node, pos, block: blockOf(node) }));
  return out;
}

const isBeat = (t: Top | undefined, id?: BlockId) => t?.block?.kind === 'beat' && (id === undefined || t.block.id === id);
const startOf = (list: Top[], i: number, doc: PMNode) => (i < list.length ? list[i]!.pos : doc.content.size);

/** The beat's lines: the beat itself and everything up to the next beat or act (its scenes). */
function beatSpan(list: Top[], i: number): [number, number] {
  let end = i + 1;
  while (end < list.length && list[end]!.block?.kind !== 'beat' && list[end]!.block?.kind !== 'act') end++;
  return [i, end];
}

/** US-051-AC1: inserts a new beat directly above the beat `before`, or at the end of the script when null. */
export function insertBeat(view: EditorView, before: BlockId | null): void {
  const list = tops(view.state.doc);
  const i = before === null ? -1 : list.findIndex((t) => isBeat(t, before));
  const at = i < 0 ? view.state.doc.content.size : list[i]!.pos;
  applyAsOneStep(view, (tr) => tr.insert(at, beatNode(newBeat(NEW_BEAT_TITLE))));
}

/** US-051-AC2: a changed title or description; the beat is then written in canonical form. */
export function updateBeat(view: EditorView, id: BlockId, change: Partial<Pick<BeatBlock, 'title' | 'description' | 'done'>>): void {
  const t = tops(view.state.doc).find((x) => isBeat(x, id));
  if (!t) return;
  const old = t.block as BeatBlock;
  const next: BeatBlock = { kind: 'beat', id: old.id, title: old.title, description: old.description, done: old.done, ...change };
  if (next.title === old.title && next.description === old.description && next.done === old.done) return;
  applyAsOneStep(view, (tr) => tr.setNodeMarkup(t.pos, null, { block: next }));
}

/** US-051-AC3: moves the beat with all its scenes above the previous beat (-1) or below the next one (+1). */
export function moveBeat(view: EditorView, id: BlockId, direction: -1 | 1): void {
  const doc = view.state.doc;
  const list = tops(doc);
  const i = list.findIndex((t) => isBeat(t, id));
  if (i < 0) return;
  const [from, to] = beatSpan(list, i);
  const a = startOf(list, from, doc);
  const b = startOf(list, to, doc);
  const content = doc.slice(a, b).content;
  if (direction < 0) {
    let k = from - 1;
    while (k >= 0 && !isBeat(list[k])) k--;
    if (k < 0) return;
    const at = list[k]!.pos;
    applyAsOneStep(view, (tr) => tr.delete(a, b).insert(at, content));
  } else {
    let n = to;
    while (n < list.length && !isBeat(list[n])) n++;
    if (n >= list.length) return;
    const at = startOf(list, beatSpan(list, n)[1], doc);
    applyAsOneStep(view, (tr) => tr.insert(at, content).delete(a, b));
  }
}

/** US-051-AC4: removes the beat line only; its scenes stay where they are. */
export function deleteBeat(view: EditorView, id: BlockId): void {
  const t = tops(view.state.doc).find((x) => isBeat(x, id));
  if (!t) return;
  applyAsOneStep(view, (tr) => tr.delete(t.pos, t.pos + t.node.nodeSize));
}

/** US-054: the scene's summary, one line; empty removes the synopsis line. The heading is then written in canonical form. */
export function setSummary(view: EditorView, sceneId: BlockId, summary: string): void {
  const t = tops(view.state.doc).find((x) => x.node.type === schema.nodes.element && x.node.attrs.id === sceneId);
  if (!t) return;
  const next = summary === '' ? null : summary;
  if ((t.node.attrs.summary ?? null) === next) return;
  applyAsOneStep(view, (tr) => tr.setNodeMarkup(t.pos, null, { ...t.node.attrs, summary: next, block: null }));
}

/**
 * US-053-AC1: an empty Scene Heading at the end of the beat (after its description, before the next
 * beat), with the cursor in it. It is not a change of the script: an empty heading is never written,
 * starts no scene, and is gone once the script is shown again (AC2, AC3).
 */
export function startScene(view: EditorView, beatId: BlockId): boolean {
  const doc = view.state.doc;
  const list = tops(doc);
  const i = list.findIndex((t) => isBeat(t, beatId));
  if (i < 0) return false;
  const at = startOf(list, beatSpan(list, i)[1], doc);
  const tr = view.state.tr.insert(at, schema.nodes.element.create({ type: 'scene_heading', id: newId() }));
  tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView().setMeta('addToHistory', false);
  view.updateState(view.state.apply(tr));
  view.focus();
  return true;
}

/** US-051-AC5: the script's own undo and redo (one history for the Outline and the Script view). */
export const undo = (view: EditorView): boolean => undoScript(view.state, view.dispatch);
export const redo = (view: EditorView): boolean => redoScript(view.state, view.dispatch);
