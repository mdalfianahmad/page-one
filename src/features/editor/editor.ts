// The script editor: one ProseMirror view plus its element bar and key hints.
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import type { Doc } from '../../core/model';
import { chromePlugin, type ChromeTargets } from './chrome';
import { toModel } from './mapping';
import { createEditorState } from './state';

export interface ScriptEditor {
  readonly view: EditorView;
  /** The script as a document model: unedited blocks are the same objects that were loaded. */
  model(): Doc;
  /** Replaces the whole script (opening a file). Starts a fresh undo history. */
  load(model: Doc | null): void;
  destroy(): void;
}

const EMPTY_BASE: Doc = { titlePage: [], blocks: [], paper: null, scratchpad: '', eol: '\n', diagnostics: [] };

let active: ScriptEditor | null = null;
/** The editor currently on screen, for menu commands. */
export const activeEditor = (): ScriptEditor | null => active;

export function createScriptEditor(mount: HTMLElement, chrome: ChromeTargets, model: Doc | null = null): ScriptEditor {
  let base: Doc = model ?? EMPTY_BASE;
  const plugins = () => [chromePlugin(chrome)];
  const v = new EditorView(mount, {
    state: createEditorState(model, plugins()),
    attributes: { class: 'script-editor', 'aria-label': 'Script', 'aria-multiline': 'true', role: 'textbox', spellcheck: 'false' },
  });
  const editor: ScriptEditor = {
    view: v,
    model: () => toModel(v.state.doc, base),
    load(next) {
      base = next ?? EMPTY_BASE;
      v.updateState(createEditorState(next, plugins()));
    },
    destroy() {
      if (active === editor) active = null;
      v.destroy();
    },
  };
  active = editor;
  return editor;
}

export type { EditorState };
