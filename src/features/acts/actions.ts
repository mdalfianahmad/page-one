// What the act controls do, bound to the editor of the open script.
import type { EditorView } from 'prosemirror-view';
import type { BlockId } from '../../core/model';
import { insertAct, removeAct } from './ops';

export interface ActActions {
  insert(beatId: BlockId, title: string): void;
  remove(actId: BlockId): void;
}

export function actActions(view: () => EditorView | null): ActActions {
  const run = (f: (v: EditorView) => void) => {
    const v = view();
    if (v && v.editable) f(v);
  };
  return {
    insert: (beatId, title) => run((v) => insertAct(v, beatId, title)),
    remove: (actId) => run((v) => removeAct(v, actId)),
  };
}
