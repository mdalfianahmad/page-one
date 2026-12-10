// The open script: one per window. Holds the document, its path, and the save wiring.
// Views and commands reach it through `filesFor(ctx)`; nothing else keeps file state.
// Every write of the script goes through the session's save scheduler (src/core/sync).
import { TextSelection } from 'prosemirror-state';
import type { AppContext } from '../../app/types';
import { read, write } from '../../core/fountain';
import { beat, doc, isEncodingError, newId, type Doc } from '../../core/model';
import { createSaveScheduler } from '../../core/sync';
import type { ScriptEditor } from '../editor';
import { schema } from '../editor/schema';
import { template } from '../templates';
import { folderOf, stemOf } from './paths';

export const RECENT_SHOWN = 10;

export interface RecentEntry {
  path: string;
  missing: boolean;
}

export interface FilesState {
  /** Null while the start screen is shown. */
  path: string | null;
}

export interface Files {
  state(): FilesState;
  subscribe(listener: () => void): () => void;
  /** The recent list as the start screen shows it: newest first, at most 10. */
  recent(): Promise<RecentEntry[]>;
  /** Asks for a file name and folder, creates the script from a beat template, and opens it. */
  newScript(templateId: string): Promise<void>;
  /** Hands the open script to the editor now on screen (a no-op for the editor it already has). */
  attach(editor: ScriptEditor | null): void;
}

interface Session {
  path: string;
  doc: Doc;
  editor: ScriptEditor | null;
  /** The text last written to (or read from) the file; a save with the same text writes nothing. */
  lastWritten: string | null;
  scheduler: ReturnType<typeof createSaveScheduler>;
  /** Created this run: the editor puts the cursor in an empty Scene Heading. */
  fresh: boolean;
}

const all = new WeakMap<AppContext, Files>();

export function filesFor(ctx: AppContext): Files {
  let files = all.get(ctx);
  if (!files) {
    files = createFiles(ctx);
    all.set(ctx, files);
  }
  return files;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The text of a new script: its Title line and the template's beats. */
export function newScriptText(path: string, templateId: string): string {
  return write(doc({ titlePage: [{ key: 'Title', value: stemOf(path) }] }, ...template(templateId).beats.map((t) => beat(t))));
}

function createFiles(ctx: AppContext): Files {
  const { fs, dialog, clock, log } = ctx.platform;
  const listeners = new Set<() => void>();
  let state: FilesState = { path: null };
  let session: Session | null = null;

  const setState = (next: FilesState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const modelOf = (s: Session): Doc => (s.editor ? s.editor.model() : s.doc);

  function makeSession(path: string, d: Doc, lastWritten: string | null, fresh: boolean): Session {
    const s: Session = {
      path,
      doc: d,
      editor: null,
      lastWritten,
      fresh,
      scheduler: createSaveScheduler({ clock, save: () => save(s) }),
    };
    return s;
  }

  async function save(s: Session): Promise<void> {
    const text = write(modelOf(s));
    if (text === s.lastWritten) return;
    await fs.writeAtomic(s.path, text);
    s.lastWritten = text;
  }

  function show(s: Session) {
    session = s;
    ctx.lifecycle.setCurrentScriptPath(s.path);
    setState({ path: s.path });
  }

  /** Puts the cursor in the first empty Scene Heading, adding one after the first beat when there is none. */
  function placeNewCursor(ed: ScriptEditor) {
    const v = ed.view;
    let at = -1;
    let afterFirstBeat = -1;
    v.state.doc.forEach((node, offset) => {
      if (at < 0 && node.type === schema.nodes.element && node.attrs.type === 'scene_heading' && node.content.size === 0) at = offset;
      if (afterFirstBeat < 0 && node.type !== schema.nodes.element) afterFirstBeat = offset + node.nodeSize;
    });
    const tr = v.state.tr;
    if (at < 0) {
      at = afterFirstBeat < 0 ? v.state.doc.content.size : afterFirstBeat;
      tr.insert(at, schema.nodes.element.create({ type: 'scene_heading', id: newId() }));
    }
    tr.setSelection(TextSelection.create(tr.doc, at + 1)).setMeta('addToHistory', false);
    v.updateState(v.state.apply(tr)); // not a change of the script: the empty heading is never written
    v.focus();
  }

  function attach(ed: ScriptEditor | null) {
    const s = session;
    if (!ed || !s || ed === s.editor) return;
    if (s.editor) s.doc = s.editor.model();
    s.editor = ed;
    ed.load(s.doc);
    ed.view.setProps({
      dispatchTransaction(tr) {
        ed.view.updateState(ed.view.state.apply(tr));
        if (tr.docChanged && session === s) s.scheduler.changed();
      },
    });
    if (s.fresh) {
      s.fresh = false;
      placeNewCursor(ed);
    }
  }

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async recent() {
      const paths = (await fs.recentList()).slice(0, RECENT_SHOWN);
      return paths.map((path) => ({ path, missing: false }));
    },
    async newScript(templateId) {
      const path = await dialog.saveScript('Untitled.fountain');
      if (!path) return;
      const text = newScriptText(path, templateId);
      const created = read(text);
      if (isEncodingError(created)) return; // never: the text is ours
      // An empty file: the first save writes the new script, through the scheduler like every save.
      const s = makeSession(path, created, null, true);
      s.scheduler.changed();
      try {
        await s.scheduler.flush();
      } catch (e) {
        s.scheduler.dispose();
        const error = message(e);
        await log.event({ type: 'save_failed', path, error });
        ctx.notices.show({ key: 'files-create', tone: 'error', text: `Could not create ${path} in ${folderOf(path)}: ${error}` });
        return;
      }
      ctx.notices.dismissKey('files-create');
      show(s);
    },
    attach,
  };
}
