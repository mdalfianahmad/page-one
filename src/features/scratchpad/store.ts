// The open script's scratchpad (US-061). The text lives in the document the editor was loaded with, so
// it is written with the script in the trailing `/* page-one` block, and never reaches the layout or an
// export (both read the editor's lines only). A change is recorded the way a paper size is (S7): a step
// that changes no line and is not in the undo history, so the save path sees that the script changed.
import type { Doc } from '../../core/model';
import type { ScriptEditor } from '../editor';

const SCRATCHPAD_META = 'pageone-scratchpad';

export interface ScratchpadStore {
  /** The open script's notes; '' with no script. */
  text(): string;
  /** False until a script is loaded into the editor. */
  ready(): boolean;
  set(text: string): void;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export function attachScratchpad(editor: ScriptEditor): ScratchpadStore {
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
    text: () => script?.scratchpad ?? '',
    ready: () => script !== null,
    set(text) {
      if (!script || script.scratchpad === text) return;
      script.scratchpad = text;
      const view = editor.view;
      view.dispatch(view.state.tr.setDocAttribute(SCRATCHPAD_META, ++revision).setMeta('addToHistory', false));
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
