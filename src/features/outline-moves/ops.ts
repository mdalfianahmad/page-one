// Moving scenes in the Outline. A scene is its heading and every line up to the next heading, beat,
// or act (US-096, from src/core/derive). A move takes those lines out and puts them back at one scene
// boundary, in ONE transaction that is one undo step. The moved lines are the same nodes, so each
// keeps its block and its source bytes: the saved file is the same paragraphs in a new order.
import type { Node as PMNode } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Block, BlockId, Doc } from '../../core/model';
import { applyAsOneStep, toModel } from '../editor';
import { integrityPlugin } from '../editor/integrity';
import { schema } from '../editor/schema';
import { outlineOf, type OutlineRow } from '../outline/store';

/** Where a scene goes: in front of another scene, or at the start or end of a beat's scenes (null: Unassigned). */
export type MoveTarget = { before: BlockId } | { startOf: BlockId | null } | { endOf: BlockId | null };

const BASE: Doc = { titlePage: [], blocks: [], paper: null, scratchpad: '', eol: '\n', diagnostics: [] };

/** The Outline's rows for the document in the editor (scene spans and beats come from src/core/derive). */
export function rowsOf(view: EditorView): OutlineRow[] {
  return outlineOf(toModel(view.state.doc, BASE), 'letter').rows;
}

interface Top {
  pos: number;
  end: number;
  id: BlockId | null;
  kind: Block['kind'] | null;
}

function tops(doc: PMNode): Top[] {
  const out: Top[] = [];
  doc.forEach((node, pos) => {
    const block = node.type === schema.nodes.opaque ? (node.attrs.block as Block | null) : null;
    out.push({ pos, end: pos + node.nodeSize, id: block ? block.id : (node.attrs.id as BlockId | null), kind: block ? block.kind : null });
  });
  return out;
}

/** Document position a target stands for, in the editor document as it is now. */
function targetPos(doc: PMNode, list: Top[], rows: OutlineRow[], target: MoveTarget): number | null {
  const indexOf = (id: BlockId) => list.findIndex((t) => t.id === id);
  if ('before' in target) {
    const i = indexOf(target.before);
    return i < 0 ? null : list[i]!.pos;
  }
  const beatId = 'startOf' in target ? target.startOf : target.endOf;
  const row = rows.find((r) => (r.beat?.id ?? null) === beatId);
  if (!row) return null;
  // US-055-AC5: the start of a beat's scenes is in front of its first scene, so any text above that
  // scene stays with the beat. With no scenes, that is the end of the beat.
  if ('startOf' in target && row.scenes.length > 0) return targetPos(doc, list, rows, { before: row.scenes[0]!.id });
  if (beatId === null) {
    // The end of the Unassigned scenes: in front of the first beat.
    const first = list.find((t) => t.kind === 'beat');
    return first ? first.pos : doc.content.size;
  }
  // The end of a beat: in front of the next beat or act line, or the end of the script.
  let i = indexOf(beatId) + 1;
  while (i < list.length && list[i]!.kind !== 'beat' && list[i]!.kind !== 'act') i++;
  return i < list.length ? list[i]!.pos : doc.content.size;
}

/**
 * Dispatches a change that only reorders lines. The editor's integrity rule treats every inserted line
 * as edited and drops its source; a move edits no line, so that rule is left out for this one
 * transaction and put back straight after. Undo and redo of it are history transactions, which the
 * rule never touches either.
 */
function dispatchReorder(view: EditorView, build: (tr: Transaction) => Transaction): void {
  const plugins = view.state.plugins;
  view.updateState(view.state.reconfigure({ plugins: plugins.filter((p) => p !== integrityPlugin) }));
  try {
    applyAsOneStep(view, build);
  } finally {
    view.updateState(view.state.reconfigure({ plugins }));
  }
}

/** US-055: moves scene `sceneId` (heading and body) to `target`. Returns false when nothing moved. */
export function moveScene(view: EditorView, sceneId: BlockId, target: MoveTarget): boolean {
  const doc = view.state.doc;
  const rows = rowsOf(view);
  const scene = rows.flatMap((r) => r.scenes).find((s) => s.id === sceneId);
  // US-113-AC2: a fixed scene stays where it is, whichever control asks.
  if (!scene || scene.fixed) return false;
  const list = tops(doc);
  const first = list.findIndex((t) => t.id === scene.blockIds[0]);
  const last = list.findIndex((t) => t.id === scene.blockIds[scene.blockIds.length - 1]);
  if (first < 0 || last < first) return false;
  const a = list[first]!.pos;
  const b = list[last]!.end;
  const at = targetPos(doc, list, rows, target);
  if (at === null || (at >= a && at <= b)) return false;
  const content = doc.slice(a, b).content;
  dispatchReorder(view, (tr) => (at < a ? tr.delete(a, b).insert(at, content) : tr.insert(at, content).delete(a, b)));
  return true;
}

/** US-113-AC1: fixes scene `sceneId` in place, or frees it. One undo step. */
export function setFixed(view: EditorView, sceneId: BlockId, fixed: boolean): void {
  let at = -1;
  view.state.doc.forEach((node, pos) => {
    if (node.type === schema.nodes.element && node.attrs.type === 'scene_heading' && node.attrs.id === sceneId) at = pos;
  });
  const node = at < 0 ? null : view.state.doc.nodeAt(at);
  if (!node || node.attrs.fixed === fixed) return;
  applyAsOneStep(view, (tr) => tr.setNodeMarkup(at, null, { ...node.attrs, fixed, block: null }));
}

/**
 * Move up and Move down: one place in the order of scenes. From the first scene of a beat, up goes to
 * the end of the row above; from the last scene, down goes to the start of the row below. Null when
 * there is nowhere to go.
 */
export function stepTarget(rows: OutlineRow[], sceneId: BlockId, direction: -1 | 1): MoveTarget | null {
  const r = rows.findIndex((x) => x.scenes.some((s) => s.id === sceneId));
  if (r < 0) return null;
  const list = rows[r]!.scenes;
  const k = list.findIndex((s) => s.id === sceneId);
  if (direction < 0) {
    if (k > 0) return { before: list[k - 1]!.id };
    return r > 0 ? { endOf: rows[r - 1]!.beat?.id ?? null } : null;
  }
  if (k + 2 < list.length) return { before: list[k + 2]!.id };
  if (k + 1 < list.length) return { endOf: rows[r]!.beat?.id ?? null };
  return r + 1 < rows.length ? { startOf: rows[r + 1]!.beat?.id ?? null } : null;
}
