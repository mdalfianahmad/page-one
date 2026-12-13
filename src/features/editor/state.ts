import { EditorState, Plugin } from 'prosemirror-state';
import type { Doc } from '../../core/model';
import { beatGuardPlugin } from './beat-guard';
import { autoParenthetical, baseKeys, editorKeymap, hiddenBeatKeys, handlePaste, parsePlainText, transformPasted } from './commands';
import { focusExitPlugin } from './focus-exit';
import { scriptHistory } from './history';
import { closeAfterPlugin, integrityPlugin } from './integrity';
import { emptyEditorDoc, toEditorDoc } from './mapping';
import { schema } from './schema';

const inputPlugin = new Plugin({
  props: {
    handleTextInput: autoParenthetical,
    handlePaste,
    transformPasted,
    clipboardTextParser: (text) => parsePlainText(text),
  },
});

export function editorPlugins(extra: Plugin[] = []): Plugin[] {
  return [focusExitPlugin, inputPlugin, editorKeymap, hiddenBeatKeys, baseKeys, scriptHistory, beatGuardPlugin, integrityPlugin, closeAfterPlugin, ...extra];
}

/** Editor state for a model document, or a new script (one empty Scene Heading) when `model` is null. */
export function createEditorState(model: Doc | null, extra: Plugin[] = []): EditorState {
  return EditorState.create({ schema, doc: model ? toEditorDoc(model) : emptyEditorDoc(), plugins: editorPlugins(extra) });
}
