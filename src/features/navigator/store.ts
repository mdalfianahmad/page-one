// The scene navigator's data (US-031): scenes grouped under beats, each with its page, and the scene
// holding the cursor. Every number, page, and grouping comes from src/core/derive; nothing is kept but
// the last result for the document on screen.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { beats, scenes } from '../../core/derive';
import type { BeatInfo, BlockId, LayoutResult, SceneInfo } from '../../core/model';

import type { ScriptEditor } from '../editor';

export interface NavigatorGroup {
  /** The beat, or null for scenes before the first beat (Unassigned). */
  beat: BeatInfo | null;
  scenes: SceneInfo[];
}

export interface NavigatorSnapshot {
  groups: NavigatorGroup[];
  sceneCount: number;
  /** Id of the scene holding the cursor (its heading's block id), or null. */
  current: BlockId | null;
}

export interface NavigatorStore {
  snapshot(): NavigatorSnapshot;
  subscribe(listener: () => void): () => void;
  /** Puts the cursor at the start of the scene's heading and scrolls the script to it (US-031-AC2). */
  select(sceneId: BlockId): void;
  destroy(): void;
}

export interface NavigatorHost {
  layout(): LayoutResult;
}

export function groupScenes(sceneList: SceneInfo[], beatList: BeatInfo[]): NavigatorGroup[] {
  const unassigned = sceneList.filter((s) => s.beatId === null);
  const byId = new Map(sceneList.map((s) => [s.id, s]));
  const groups: NavigatorGroup[] = beatList.map((b) => ({ beat: b, scenes: b.sceneIds.map((id) => byId.get(id)!).filter(Boolean) }));
  return unassigned.length || groups.length === 0 ? [{ beat: null, scenes: unassigned }, ...groups] : groups;
}

const headLineId = (view: EditorView): BlockId | null => {
  const $h = view.state.selection.$head;
  return $h.depth >= 1 ? ((($h.node(1).attrs.id as BlockId | null) ?? null)) : null;
};

export const EMPTY_NAVIGATOR: NavigatorSnapshot = { groups: [], sceneCount: 0, current: null };

export function attachNavigator(editor: ScriptEditor, host: NavigatorHost): NavigatorStore {
  const view = editor.view;
  const listeners = new Set<() => void>();
  let data: { doc: PMNode; layout: LayoutResult; groups: NavigatorGroup[]; scenes: SceneInfo[] } | null = null;
  let snap: NavigatorSnapshot = EMPTY_NAVIGATOR;

  const refresh = () => {
    const layout = host.layout();
    if (!data || data.doc !== view.state.doc || data.layout !== layout) {
      const model = editor.model();
      const sceneList = scenes(model, layout);
      data = { doc: view.state.doc, layout, scenes: sceneList, groups: groupScenes(sceneList, beats(model, layout)) };
    }
    const line = headLineId(view);
    const current = line ? (data.scenes.find((s) => s.blockIds.includes(line))?.id ?? null) : null;
    if (snap.groups !== data.groups || snap.current !== current) {
      snap = { groups: data.groups, sceneCount: data.scenes.length, current };
      listeners.forEach((l) => l());
    }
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
    select(sceneId) {
      let at = -1;
      view.state.doc.forEach((node, offset) => {
        if (at === -1 && node.attrs.id === sceneId) at = offset;
      });
      if (at === -1) return;
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at + 1)).scrollIntoView());
      view.focus();
      // The heading itself is brought to the top of the script area, not just into view at its edge.
      (view.nodeDOM(at) as HTMLElement | null)?.scrollIntoView?.({ block: 'start' });
    },
    destroy() {
      view.setProps({ plugins: (view.props.plugins ?? []).filter((p) => p !== plugin) });
      listeners.clear();
    },
  };
}
