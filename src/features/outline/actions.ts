// What the Outline's controls do, bound to the editor of the open script.
import type { EditorView } from 'prosemirror-view';
import { applyTemplate } from './ops';

export interface OutlineActions {
  applyTemplate(templateId: string): void;
}

export function outlineActions(view: () => EditorView | null): OutlineActions {
  const run = (f: (v: EditorView) => void) => {
    const v = view();
    if (v) f(v);
  };
  return {
    applyTemplate: (id) => run((v) => applyTemplate(v, id)),
  };
}
