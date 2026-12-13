// The Outline's data: beat rows and scene cards for the script in the editor. Every number, status,
// length, and count comes from src/core/derive; nothing is kept but the last result for the document
// in the editor, so the Outline holds no copy of scenes or beats.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { beats, emptyBeatCount, scenes } from '../../core/derive';
import { layout } from '../../core/layout';
import type { BeatInfo, Doc, Paper, SceneInfo } from '../../core/model';
import type { ScriptEditor } from '../editor';

export interface OutlineRow {
  /** The beat, or null for the Unassigned row (scenes above the first beat). */
  beat: BeatInfo | null;
  scenes: SceneInfo[];
}

export interface OutlineSnapshot {
  rows: OutlineRow[];
  beatCount: number;
  /** The empty-beat count from src/core/derive (US-096-AC5), or 'No beats yet'; '' when every beat has a scene (US-050-AC7). */
  emptyLabel: string;
  /** The last scene's number from src/core/derive, or 0 with no scenes (the story shape strip's block floor). */
  lastSceneNumber: number;
}

export interface OutlineStore {
  snapshot(): OutlineSnapshot;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export const EMPTY_OUTLINE: OutlineSnapshot = { rows: [], beatCount: 0, emptyLabel: '', lastSceneNumber: 0 };

export function outlineOf(model: Doc, paper: Paper): OutlineSnapshot {
  const l = layout(model, { paper });
  const sceneList = scenes(model, l);
  const beatList = beats(model, l);
  const byId = new Map(sceneList.map((s) => [s.id, s]));
  const rows: OutlineRow[] = beatList.map((b) => ({
    beat: b,
    scenes: b.sceneIds.map((id) => byId.get(id)!).filter(Boolean),
  }));
  // US-056: scenes above the first beat, or every scene when there are no beats, are never hidden.
  const unassigned = sceneList.filter((s) => s.beatId === null);
  if (unassigned.length || beatList.length === 0) rows.unshift({ beat: null, scenes: unassigned });
  const count = emptyBeatCount(model);
  // US-050-AC7: the count is a warning, shown only while a beat has no scenes.
  const emptyLabel = count.total > 0 && count.empty === 0 ? '' : count.label;
  return { rows, beatCount: beatList.length, emptyLabel, lastSceneNumber: sceneList.at(-1)?.number ?? 0 };
}

export function attachOutline(editor: ScriptEditor, host: { paper(): Paper }): OutlineStore {
  const view = editor.view;
  const listeners = new Set<() => void>();
  let seen: PMNode | null = null;
  let snap: OutlineSnapshot = EMPTY_OUTLINE;
  const refresh = () => {
    if (seen === view.state.doc) return;
    seen = view.state.doc;
    const model = editor.model();
    snap = outlineOf(model, model.paper ?? host.paper());
    listeners.forEach((l) => l());
  };
  // The plugin view is made again when the editor loads another script, so it refreshes when made too.
  const plugin = new Plugin({
    view: () => {
      refresh();
      return { update: refresh };
    },
  });
  view.setProps({ plugins: [...(view.props.plugins ?? []), plugin] });
  return {
    snapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      view.setProps({ plugins: (view.props.plugins ?? []).filter((p) => p !== plugin) });
      listeners.clear();
    },
  };
}
