// Edit menu: the script editor's own keys (US-026, US-027), registered so the menus and the shortcut list
// (US-092-AC3) show the keys the editor really binds (src/features/editor/commands.ts `editorKeymap`).
// The editor handles the key presses itself; these commands run the same editor commands from the menu.
// "Leave the script editor" has no menu: it documents Esc then Tab (US-092-AC1) in the shortcut list.
import type { CommandDef } from '../app/types';
import { activeEditor, canRedo, canUndo, EMPHASIS, leaveEditor, LEAVE_EDITOR_KEYS, redoScript, undoScript } from '../features/editor';
import type { Command, EditorState } from 'prosemirror-state';

function inEditor(cmd: Command): () => void {
  return () => {
    const editor = activeEditor();
    if (!editor) return;
    cmd(editor.view.state, editor.view.dispatch);
    editor.view.focus();
  };
}

const hasEditor = () => activeEditor() !== null;

/** A focused text field outside the script (an Outline beat title, a title page field), or null. */
const TEXT_INPUTS = new Set(['text', 'search', 'email', 'url', 'number', 'password', 'tel']);

function focusedField(): HTMLInputElement | HTMLTextAreaElement | null {
  const el = typeof document === 'undefined' ? null : document.activeElement;
  const editable = (f: HTMLInputElement | HTMLTextAreaElement) => !f.readOnly && !f.disabled;
  if (el instanceof HTMLTextAreaElement) return editable(el) ? el : null;
  if (el instanceof HTMLInputElement) return TEXT_INPUTS.has(el.type) && editable(el) ? el : null;
  return null;
}

/** Bold, italic, underline: the script's, so not while typing in another text field (its ⌘B reaches the menu). */
const scriptHasFocusOrNothingElse = () => hasEditor() && !focusedField();

/**
 * Undo and Redo act on what has focus (US-099-AC3): a text field's own undo when one has focus, otherwise
 * the script's. Matters for the macOS menu bar, whose ⌘Z reaches this command when a field has focus.
 */
function historyCommand(field: 'undo' | 'redo', script: Command, can: (state: EditorState) => boolean): Pick<CommandDef, 'enabled' | 'run'> {
  return {
    enabled: () => {
      if (focusedField()) return true;
      const e = activeEditor();
      return !!e && can(e.view.state);
    },
    run: () => {
      if (focusedField()) {
        document.execCommand(field);
        return;
      }
      inEditor(script)();
    },
  };
}

const editorKeyCommands: CommandDef[] = [
  { id: 'edit.undo', label: 'Undo', menu: 'edit', order: 10, shortcut: 'Mod+Z', ...historyCommand('undo', undoScript, canUndo) },
  { id: 'edit.redo', label: 'Redo', menu: 'edit', order: 11, shortcut: 'Mod+Shift+Z', ...historyCommand('redo', redoScript, canRedo) },
  // The editor also binds Mod+Y to redo (Ctrl+Y on Windows, Cmd+Y on macOS). A command has one shortcut, so
  // the second key is its own menu-less command; the shortcut list shows both keys on the one Redo row.
  { id: 'edit.redo-alt', label: 'Redo', shortcut: 'Mod+Y', enabled: () => { const e = activeEditor(); return !!e && canRedo(e.view.state); }, run: inEditor(redoScript) },
  { id: 'edit.bold', label: 'Bold', menu: 'edit', order: 20, shortcut: 'Mod+B', enabled: scriptHasFocusOrNothingElse, run: inEditor(EMPHASIS.bold) },
  { id: 'edit.italic', label: 'Italic', menu: 'edit', order: 21, shortcut: 'Mod+I', enabled: scriptHasFocusOrNothingElse, run: inEditor(EMPHASIS.italic) },
  { id: 'edit.underline', label: 'Underline', menu: 'edit', order: 22, shortcut: 'Mod+U', enabled: scriptHasFocusOrNothingElse, run: inEditor(EMPHASIS.underline) },
  {
    id: 'edit.leave-editor',
    label: 'Leave the script editor',
    shortcut: LEAVE_EDITOR_KEYS,
    enabled: hasEditor,
    run: () => {
      const editor = activeEditor();
      if (editor) leaveEditor(editor.view);
    },
  },
];

export default editorKeyCommands;
