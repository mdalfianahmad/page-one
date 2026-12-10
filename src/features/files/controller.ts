// The open script: one per window. Holds the document, its path, and the save wiring.
// Views and commands reach it through `filesFor(ctx)`; nothing else keeps file state.
// Every write of the script goes through the session's save scheduler (src/core/sync).
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { AppContext } from '../../app/types';
import { DriverError } from '../../platform/types';
import { read, write } from '../../core/fountain';
import { beat, doc, isEncodingError, newId, type Doc } from '../../core/model';
import { createSaveScheduler } from '../../core/sync';
import type { ScriptEditor } from '../editor';
import { schema } from '../editor/schema';
import { blockLines } from '../filenotes/lines';
import { template } from '../templates';
import { folderOf, stemOf } from './paths';

export const RECENT_SHOWN = 10;

export interface RecentEntry {
  path: string;
  missing: boolean;
}

export interface FileNote {
  line: number;
  reason: string;
  /** The block read from that line, if any. */
  blockId: string | null;
}

export interface FilesState {
  /** Null while the start screen is shown. */
  path: string | null;
  readOnly: boolean;
  notes: readonly FileNote[];
}

export interface Files {
  state(): FilesState;
  subscribe(listener: () => void): () => void;
  /** The recent list as the start screen shows it: newest first, at most 10. */
  recent(): Promise<RecentEntry[]>;
  /** Asks for a file name and folder, creates the script from a beat template, and opens it. */
  newScript(templateId: string): Promise<void>;
  /** Once per window: listens for dropped files and opens a script handed over at launch. */
  start(): void;
  /** Opens the system dialog and opens the chosen script. */
  openDialog(): Promise<void>;
  /** Opens a script by path (a dropped file, a launch argument, or a granted path). */
  openPath(path: string): Promise<void>;
  openRecent(path: string): Promise<void>;
  removeRecent(path: string): Promise<void>;
  /** Saves now if anything is unsaved (Ctrl/Cmd+S). Shows nothing. */
  saveNow(): Promise<void>;
  /** Scrolls the editor to the line of a file note and puts the cursor there. */
  reveal(note: FileNote): void;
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
  /** Not valid UTF-8: shown, never saved. */
  readOnly: boolean;
  notes: FileNote[];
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
  let state: FilesState = { path: null, readOnly: false, notes: [] };
  let session: Session | null = null;
  let started = false;

  const setState = (next: FilesState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const modelOf = (s: Session): Doc => (s.editor ? s.editor.model() : s.doc);

  function makeSession(path: string, d: Doc, lastWritten: string | null, fresh: boolean, readOnly = false): Session {
    const toBlock = blockLines(d);
    const s: Session = {
      path,
      doc: d,
      editor: null,
      lastWritten,
      fresh,
      readOnly,
      notes: d.diagnostics.map((n) => ({ ...n, blockId: toBlock(n.line) })),
      scheduler: createSaveScheduler({ clock, save: () => save(s) }),
    };
    return s;
  }

  async function save(s: Session): Promise<void> {
    if (s.readOnly) return;
    const text = write(modelOf(s));
    if (text === s.lastWritten) return;
    await fs.writeAtomic(s.path, text);
    s.lastWritten = text;
  }

  function show(s: Session) {
    if (session && session !== s) close(session);
    session = s;
    ctx.lifecycle.setCurrentScriptPath(s.path);
    setState({ path: s.path, readOnly: s.readOnly, notes: s.notes });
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
      editable: () => !s.readOnly,
      dispatchTransaction(tr) {
        ed.view.updateState(ed.view.state.apply(tr));
        if (tr.docChanged && session === s && !s.readOnly) s.scheduler.changed();
      },
    });
    if (s.fresh) {
      s.fresh = false;
      placeNewCursor(ed);
    }
  }

  /** A recent entry exists when it can be granted and has a file behind it. */
  async function exists(path: string): Promise<boolean> {
    try {
      await fs.grantRecent(path);
      return (await fs.stat(path)) !== null;
    } catch (e) {
      return !(e instanceof DriverError && e.kind === 'not_found');
    }
  }

  async function failOpen(path: string, e: unknown) {
    const error = message(e);
    await log.event({ type: 'error', area: 'fs', error: `open ${path}: ${error}` });
    ctx.notices.show({ key: 'files-open', tone: 'error', text: `Could not open ${path}: ${error}` });
  }

  /** Completes the pending save of the open script. False when it failed: the script then stays open. */
  async function finishPending(): Promise<boolean> {
    const s = session;
    if (!s) return true;
    try {
      await s.scheduler.flush();
      return true;
    } catch {
      return false; // the save failure is already shown and logged, and retries
    }
  }

  function close(s: Session) {
    s.scheduler.dispose();
  }

  async function openPath(path: string): Promise<void> {
    // The window is brought forward by the operating system when it hands the path over; nothing else happens.
    if (session?.path === path) return;
    if (!(await finishPending())) return;
    let bytes: Uint8Array;
    try {
      bytes = await fs.read(path);
    } catch (e) {
      await failOpen(path, e);
      return;
    }
    const strict = read(bytes);
    let s: Session;
    if (isEncodingError(strict)) {
      // Shown with replacement characters, read-only, so the file is never rewritten in another encoding.
      const shown = read(new TextDecoder().decode(bytes)) as Doc;
      s = makeSession(path, shown, null, false, true);
      await log.event({ type: 'error', area: 'fs', error: `encoding ${path}: ${strict.message}` });
      ctx.notices.show({ key: 'files-open', tone: 'error', text: `${path}: ${strict.message} Opened read-only; nothing will be saved.` });
    } else {
      s = makeSession(path, strict, write(strict), false);
      ctx.notices.dismissKey('files-open');
    }
    const d = s.doc;
    await log.event({ type: 'script_opened', path, count: d.diagnostics.length });
    show(s);
  }

  function reveal(note: FileNote) {
    const ed = session?.editor;
    if (!ed || !note.blockId) return;
    const v = ed.view;
    let at = -1;
    v.state.doc.forEach((n, off) => {
      const id = n.type === schema.nodes.element ? n.attrs.id : (n.attrs.block as { id?: string } | null)?.id;
      if (at < 0 && id === note.blockId) at = off;
    });
    if (at < 0) return;
    const node = v.state.doc.nodeAt(at)!;
    const sel = node.isTextblock ? TextSelection.create(v.state.doc, at + 1) : NodeSelection.create(v.state.doc, at);
    v.dispatch(v.state.tr.setSelection(sel));
    (v.nodeDOM(at) as HTMLElement | null)?.scrollIntoView({ block: 'center' });
    v.focus();
  }

  async function saveNow() {
    await finishPending();
  }

  return {
    saveNow,
    reveal,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async recent() {
      const paths = (await fs.recentList()).slice(0, RECENT_SHOWN);
      return Promise.all(paths.map(async (path) => ({ path, missing: !(await exists(path)) })));
    },
    start() {
      if (started) return;
      started = true;
      ctx.platform.window.onFileDrop((path) => void openPath(path));
      // Closing or quitting completes the pending save first; there is no "save changes?" prompt.
      ctx.lifecycle.registerBeforeQuit('save script', async () => {
        if (session) await session.scheduler.flush();
      });
      document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void saveNow();
        }
      });
      void ctx.platform.window.launchArgs().then((a) => (a.scriptPath ? openPath(a.scriptPath) : undefined));
    },
    async openDialog() {
      const path = await dialog.openScript();
      if (path) await openPath(path);
    },
    openPath,
    async openRecent(path) {
      try {
        await fs.grantRecent(path);
      } catch (e) {
        await failOpen(path, e);
        return;
      }
      await openPath(path);
    },
    removeRecent: (path) => fs.recentRemove(path),
    async newScript(templateId) {
      const path = await dialog.saveScript('Untitled.fountain');
      if (!path || !(await finishPending())) return;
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
