// The open script's title page, for the Title Page view. Like the paper size (S7) and the scratchpad,
// it lives in the document the editor was loaded with and is written with the script; a change is a
// step that changes no line and is not in the undo history, so the save path sees it.
import type { Doc, TitleField } from '../../core/model';
import type { ScriptEditor } from '../../features/editor';
import { withField } from './fields';

const TITLE_META = 'pageone-title-page';

export interface TitlePageStore {
  /** Null with no script open. */
  fields(): readonly TitleField[] | null;
  set(key: string, value: string): void;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export function attachTitlePage(editor: ScriptEditor): TitlePageStore {
  let script: Doc | null = null;
  let revision = 0;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());
  const load = editor.load;
  editor.load = (next) => {
    script = next;
    load(next);
    notify();
  };
  return {
    fields: () => script?.titlePage ?? null,
    set(key, value) {
      if (!script) return;
      const next = withField(script.titlePage, key, value);
      if (JSON.stringify(next) === JSON.stringify(script.titlePage)) return;
      script.titlePage = next;
      const view = editor.view;
      view.dispatch(view.state.tr.setDocAttribute(TITLE_META, ++revision).setMeta('addToHistory', false));
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      editor.load = load;
      listeners.clear();
    },
  };
}
