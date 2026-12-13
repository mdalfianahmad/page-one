// The open script as the assistant sees it: the document in the editor on screen while a script is open.
// Several editors may be mounted (Script, Outline, Title Page); they all edit the one open script, and
// `activeEditor()` is the one the files controller hands it to.
import type { AppContext } from '../../app/types';
import type { Doc, Paper } from '../../core/model';
import { activeEditor, type ScriptEditor } from '../editor';
import { filesFor } from '../files/controller';
import { isPaper, PAPER_SETTING } from '../pages/settings';

export interface OpenScript {
  editor: ScriptEditor;
  model: Doc;
  readOnly: boolean;
}

/** The open script's editor, or null with no script open (the start screen). */
export function openEditor(ctx: AppContext): ScriptEditor | null {
  if (filesFor(ctx).state().path === null) return null;
  return activeEditor();
}

export function openScript(ctx: AppContext): OpenScript | null {
  const editor = openEditor(ctx);
  if (!editor) return null;
  return { editor, model: editor.model(), readOnly: filesFor(ctx).state().readOnly };
}

/** The paper the script is laid out on: its own setting, else the default from the settings. */
export function paperOf(ctx: AppContext, model: Doc): Paper {
  if (model.paper) return model.paper;
  try {
    const p = ctx.settings.get(PAPER_SETTING);
    return isPaper(p) ? p : 'letter';
  } catch {
    return 'letter';
  }
}
