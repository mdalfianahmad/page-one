export { createScriptEditor, activeEditor, type ScriptEditor } from './editor';
export { createEditorState, editorPlugins } from './state';
export { toModel, toEditorDoc } from './mapping';
export { scriptHistory, undoScript, redoScript, applyAsOneStep, canUndo, canRedo } from './history';
export { TRANSITIONS, ELEMENT_LABELS, UPPER_CASE_ELEMENTS } from './transitions';
export { EMPHASIS, setElement } from './commands';
