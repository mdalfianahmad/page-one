// The open script: one per window. Holds the document, its path, and the save wiring.
// Views and commands reach it through `filesFor(ctx)`; nothing else keeps file state.
// Every write of the script goes through the session's save scheduler (src/core/sync).
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { AppContext } from '../../app/types';
import { DriverError, type FileEvent, type TimerHandle } from '../../platform/types';
import { SAVE_RETRY_MS } from '../../core/constants';
import { read, write } from '../../core/fountain';
import { beat, doc, isEncodingError, newId, type Doc, type TitleField } from '../../core/model';
import { createSaveScheduler, merge3 } from '../../core/sync';
import { activeEditor, type ScriptEditor } from '../editor';
import { createOutside, type Outside } from '../outside';
import { applyOutside } from '../outside/apply';
import { snapshotsFor } from '../outside/snapshots';
import { schema } from '../editor/schema';
import { blockLines } from '../filenotes/lines';
import { template } from '../templates';
import { fileName, folderOf, stemOf } from './paths';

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
  /** Asks for a new location, writes the script there, and continues from there. */
  saveCopyAs(): Promise<void>;
  /** Saves now if anything is unsaved (Ctrl/Cmd+S). Shows nothing. False when the save failed (its notice is showing). */
  saveNow(): Promise<boolean>;
  /**
   * Sets the open script's title page as the Title Page view does: a change the save path sees, outside the
   * undo history. False with no script open or a read-only script.
   */
  setTitlePage(fields: TitleField[]): boolean;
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
  /** Moved or deleted outside the app: nothing is written until it reappears or is saved elsewhere. */
  missing: boolean;
  /** Reappeared with content that conflicts with ours: never saved over. */
  held: boolean;
  /** The last save failed; its notice is showing. */
  failing: boolean;
  retry: TimerHandle | null;
  unwatch: Promise<(() => void) | null>;
  /** Outside changes to this script (S6): watcher events, focus re-checks, snapshots. */
  outside: Outside | null;
  /** The document the editor was loaded with: the editor's model keeps its title page, paper, scratchpad, and line endings. */
  base: Doc | null;
}

const all = new WeakMap<AppContext, Files>();

/** The document attribute the Title Page view steps (src/views/title/store.ts). */
const TITLE_PAGE_META = 'pageone-title-page';

/** The window's started files (one per window; the latest one in tests that boot several). */
let current: { reattach(): void; saveNow(): void } | null = null;
let listening = false;

function listenOnce() {
  if (listening) return;
  listening = true;
  // Capture phase: runs before the editor sees the pointer or the key.
  for (const type of ['click', 'focusin', 'pointerdown'] as const) document.addEventListener(type, () => current?.reattach(), true);
  document.addEventListener('keydown', () => current?.reattach(), true);
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      current?.saveNow();
    }
  });
}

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

  /** Takes an outside version's title page, paper, scratchpad, and line endings (its blocks reach the editor as edits). */
  function adopt(s: Session, next: Doc) {
    if (s.editor && s.base) {
      s.base.titlePage = next.titlePage;
      s.base.paper = next.paper;
      s.base.scratchpad = next.scratchpad;
      s.base.eol = next.eol;
    } else s.doc = next;
  }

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
      missing: false,
      held: false,
      failing: false,
      retry: null,
      unwatch: Promise.resolve(null),
      outside: null,
      base: null,
    };
    return s;
  }

  /** The scheduler's save: writes the document when it differs from what the file holds. */
  async function save(s: Session): Promise<void> {
    if (s.readOnly || s.held) return;
    if (s.missing) {
      if ((await fs.stat(s.path).catch(() => null)) === null) {
        retryLater(s);
        throw new DriverError('not_found', 'The file is missing', s.path);
      }
      await reappeared(s);
      if (s.missing || s.held) return;
    }
    const text = write(modelOf(s));
    if (text === s.lastWritten) return;
    try {
      await fs.writeAtomic(s.path, text);
    } catch (e) {
      await saveFailed(s, e);
      throw e;
    }
    s.lastWritten = text;
    void s.outside?.saved(text).catch(() => undefined);
    if (s.failing) {
      s.failing = false;
      ctx.notices.dismissKey('files-save');
    }
  }

  /** US-071-AC3: the document stays open and editable; the notice and the log name the path and the OS error. */
  async function saveFailed(s: Session, e: unknown) {
    const error = message(e);
    s.failing = true;
    retryLater(s);
    await log.event({ type: 'save_failed', path: s.path, error });
    ctx.notices.show({
      key: 'files-save',
      tone: 'error',
      text: `Could not save ${s.path}: ${error}. Your script is still open; saving again every ${SAVE_RETRY_MS / 1000} seconds.`,
    });
  }

  function retryLater(s: Session) {
    if (s.retry !== null) return;
    s.retry = clock.setTimer(SAVE_RETRY_MS, () => {
      s.retry = null;
      if (session === s) void s.scheduler.flush().catch(() => undefined);
    });
  }

  async function onFileEvent(s: Session, e: FileEvent) {
    if (session !== s) return;
    if (!s.missing && (e.kind === 'remove' || e.kind === 'rename')) {
      if ((await fs.stat(s.path).catch(() => null)) !== null) {
        s.outside?.fileEvent(); // replaced by a temporary file, or already recreated
        return;
      }
      s.missing = true;
      await log.event({ type: 'error', area: 'watch', error: `missing ${s.path}` });
      ctx.notices.show({
        key: 'files-missing',
        tone: 'error',
        text: `The script was moved or deleted outside Page One. It is still open here. Last known path: ${s.path}. Use Save a copy as to keep it.`,
      });
    } else if (s.missing && (e.kind === 'create' || e.kind === 'modify')) {
      await reappeared(s);
    } else if (!s.missing) {
      s.outside?.fileEvent();
    }
  }

  /** US-078-AC3: the file is back at its path. Different content is an outside change, merged with ours. */
  async function reappeared(s: Session) {
    let bytes: Uint8Array;
    try {
      bytes = await fs.read(s.path);
    } catch {
      return; // still gone
    }
    s.missing = false;
    ctx.notices.dismissKey('files-missing');
    const disk = read(bytes);
    const theirs = isEncodingError(disk) ? null : write(disk);
    if (theirs === s.lastWritten) {
      if (write(modelOf(s)) !== theirs) s.scheduler.changed();
      return;
    }
    // US-076-AC1: the previous version is stored before the reappeared file changes anything (S6).
    if (theirs !== null && s.lastWritten !== null) {
      await snapshotsFor(ctx)
        .store(s.path, s.lastWritten)
        .catch((e) => log.event({ type: 'error', area: 'snapshot', error: `${s.path}: ${message(e)}` }));
    }
    const ours = write(modelOf(s));
    const merged = theirs === null ? null : merge3(s.lastWritten ?? '', ours, theirs);
    if (!merged || merged.conflicts.length > 0) {
      s.held = true;
      await log.event({ type: 'merge_conflict', path: s.path, count: merged ? merged.conflicts.length : 1 });
      ctx.notices.show({
        key: 'files-missing',
        tone: 'error',
        text: `${s.path} came back with changes that conflict with yours. Your version is still open and is not saved over it. Use Save a copy as to keep it.`,
      });
      return;
    }
    const next = read(merged.text) as Doc;
    s.lastWritten = theirs;
    adopt(s, next);
    if (s.editor) applyOutside(s.editor.view, next); // paragraph-level edits in one transaction (S6)
    await log.event({ type: 'outside_change_applied', path: s.path });
    if (merged.text !== theirs) s.scheduler.changed();
  }

  function show(s: Session) {
    if (session && session !== s) close(session);
    session = s;
    s.unwatch = fs.watch(s.path, (e) => void onFileEvent(s, e)).catch(() => null);
    if (!s.readOnly) s.outside = createOutside(ctx, outsideHost(s));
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
    if (s.editor) s.doc = modelOf(s);
    ed.load(s.doc);
    s.base = s.doc;
    bind(s, ed);
    // The new-script cursor goes to an editor the writer can see (US-010-AC4), never to the hidden editor
    // of the Outline or Title Page: it waits for the Script view's editor.
    if (s.fresh && !ed.view.dom.closest('[hidden]')) {
      s.fresh = false;
      placeNewCursor(ed);
    }
  }

  /** Routes the editor's changes to the session's save scheduler. */
  function bind(s: Session, ed: ScriptEditor) {
    s.editor = ed;
    ed.view.setProps({
      editable: () => !s.readOnly,
      dispatchTransaction(tr) {
        ed.view.updateState(ed.view.state.apply(tr));
        if (tr.docChanged && session === s && !s.readOnly) s.scheduler.changed();
      },
    });
  }

  /** US-078-AC2: writes the document to a new place, through a scheduler for that place, and continues there. */
  async function saveCopyAs() {
    const from = session;
    if (!from) return;
    const path = await dialog.saveScript(fileName(from.path));
    if (!path || session !== from) return;
    const d = modelOf(from);
    const s = makeSession(path, d, null, false, false);
    s.notes = from.notes;
    s.base = from.base;
    s.scheduler.changed();
    try {
      await s.scheduler.flush();
    } catch (e) {
      s.scheduler.dispose();
      if (s.retry !== null) clock.clearTimer(s.retry);
      ctx.notices.dismissKey('files-save');
      const error = message(e);
      ctx.notices.show({ key: 'files-copy', tone: 'error', text: `Could not save a copy in ${folderOf(path)}: ${error}` });
      return;
    }
    ctx.notices.dismissKey('files-copy');
    const ed = from.editor;
    from.editor = null;
    show(s);
    if (ed) bind(s, ed);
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

  /** What the outside-change handling may see and do for one session. */
  function outsideHost(s: Session) {
    return {
      path: s.path,
      model: () => modelOf(s),
      editor: () => s.editor,
      lastWritten: () => s.lastWritten,
      setLastWritten: (text: string) => void (s.lastWritten = text),
      adopt: (next: Doc) => adopt(s, next),
      changed: () => s.scheduler.changed(),
      active: () => session === s && !s.missing && !s.held,
    };
  }

  function close(s: Session) {
    s.outside?.dispose();
    s.scheduler.dispose();
    if (s.retry !== null) clock.clearTimer(s.retry);
    void s.unwatch.then((stop) => stop?.());
    ctx.notices.dismissKey('files-save');
    ctx.notices.dismissKey('files-missing');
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

  async function saveNow(): Promise<boolean> {
    return finishPending();
  }

  function setTitlePage(fields: TitleField[]): boolean {
    const s = session;
    if (!s || s.readOnly) return false;
    if (s.editor && s.base) {
      s.base.titlePage = fields;
      // A step that changes no line and is not in the undo history (as the Title Page view's edits), so the
      // save path and every listener to the editor see that the script changed.
      const view = s.editor.view;
      const revision = (Number(view.state.doc.attrs[TITLE_PAGE_META]) || 0) + 1;
      view.dispatch(view.state.tr.setDocAttribute(TITLE_PAGE_META, revision).setMeta('addToHistory', false));
    } else {
      s.doc = { ...s.doc, titlePage: fields };
      s.scheduler.changed();
    }
    listeners.forEach((l) => l()); // an open Title Page view shows the new fields (US-109-AC6)
    return true;
  }

  return {
    saveCopyAs,
    saveNow,
    setTitlePage,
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
      // US-007-AC1, US-073-AC6: a change whose file event was missed is applied when the window comes to the front.
      ctx.platform.window.onFocusChange((focused) => {
        if (focused) session?.outside?.recheck();
      });
      // Closing or quitting completes the pending save first; there is no "save changes?" prompt.
      ctx.lifecycle.registerBeforeQuit('save script', async () => {
        const s = session;
        if (!s) return;
        s.missing = false; // at quit, a moved or deleted script is written back to its last known path rather than lost
        await s.scheduler.flush();
      });
      // The Script view makes a new editor each time it is shown; hand it the open script before it is typed in.
      listenOnce();
      current = { reattach: () => attach(activeEditor()), saveNow: () => void saveNow() };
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
