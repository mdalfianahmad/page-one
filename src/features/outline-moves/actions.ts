// What the Move controls do, bound to the editor of the open script.
import type { EditorView } from 'prosemirror-view';
import type { BlockId } from '../../core/model';
import { moveScene, rowsOf, stepTarget, type MoveTarget } from './ops';

export interface MoveActions {
  moveScene(sceneId: BlockId, target: MoveTarget): void;
  /** Move up (-1) or Move down (+1). */
  step(sceneId: BlockId, direction: -1 | 1): void;
}

export function moveActions(view: () => EditorView | null): MoveActions {
  const run = (f: (v: EditorView) => void) => {
    const v = view();
    if (v && v.editable) f(v); // a read-only script is not changed from the Outline either
  };
  return {
    moveScene: (id, target) => run((v) => void moveScene(v, id, target)),
    step: (id, direction) =>
      run((v) => {
        const target = stepTarget(rowsOf(v), id, direction);
        if (target) moveScene(v, id, target);
      }),
  };
}
