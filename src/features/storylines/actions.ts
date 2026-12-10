// What the storyline controls do, bound to the editor of the open script.
import type { EditorView } from 'prosemirror-view';
import type { BlockId } from '../../core/model';
import { redo, undo } from '../outline/ops';
import { deleteStoryline, renameStoryline, setStoryline } from './ops';

export interface StorylineActions {
  assign(sceneId: BlockId, name: string | null): void;
  rename(from: string, to: string): void;
  remove(name: string): void;
  /** The script's one undo history, for keys pressed in the storyline picker (US-027-AC5). */
  undo(): void;
  redo(): void;
}

export function storylineActions(view: () => EditorView | null): StorylineActions {
  const run = (f: (v: EditorView) => void) => {
    const v = view();
    if (v && v.editable) f(v);
  };
  return {
    assign: (id, name) => run((v) => setStoryline(v, id, name)),
    rename: (from, to) => run((v) => renameStoryline(v, from, to)),
    remove: (name) => run((v) => deleteStoryline(v, name)),
    undo: () => run((v) => void undo(v)),
    redo: () => run((v) => void redo(v)),
  };
}

export const NO_STORYLINE_ACTIONS: StorylineActions = { assign: () => {}, rename: () => {}, remove: () => {}, undo: () => {}, redo: () => {} };
