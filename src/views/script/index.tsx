import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { createScriptEditor, type ScriptEditor } from '../../features/editor';
import { attachAutocomplete } from '../../features/autocomplete';
import { attachFocus, FocusBar, type FocusStore } from '../../features/focus';
import { filesFor } from '../../features/files/controller';
import { attachFind, FindBar, type FindController } from '../../features/find';
import { attachNavigator, foldMemoryFor, Navigator, type NavigatorStore } from '../../features/navigator';
import { attachPages, PAPER_LABELS, ZOOM_LEVELS, ZOOM_SETTING, type PageStatus } from '../../features/pages';
import { attachScratchpad, Scratchpad, type ScratchpadStore } from '../../features/scratchpad';
import { needsScript } from '../start/NoScript';
import './script.css';

declare global {
  interface Window {
    /** Browser-test hook, present only with the fake platform drivers. */
    __pageOneEditor?: ScriptEditor;
  }
}

function showStatus(position: HTMLElement | null, paper: HTMLElement | null, s: PageStatus) {
  const text = `Page ${s.current} of ${s.total}`;
  if (position && position.textContent !== text) position.textContent = text;
  if (paper && paper.textContent !== PAPER_LABELS[s.paper]) paper.textContent = PAPER_LABELS[s.paper];
}

function ScriptView({ ctx }: { ctx: AppContext }) {
  const toolbar = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const hints = useRef<HTMLDivElement>(null);
  const position = useRef<HTMLSpanElement>(null);
  const paper = useRef<HTMLSpanElement>(null);
  const fake = ctx.platform.kind === 'fake';
  const [find, setFind] = useState<FindController | null>(null);
  const [navigator, setNavigator] = useState<NavigatorStore | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [scratchpad, setScratchpad] = useState<ScratchpadStore | null>(null);
  const [focus, setFocus] = useState<FocusStore | null>(null);
  const files = filesFor(ctx);
  const scriptPath = useSyncExternalStore(files.subscribe, () => files.state().path);
  const zoom = useSyncExternalStore(ctx.settings.subscribe, () => ctx.settings.get<number>(ZOOM_SETTING));
  useEffect(() => {
    const editor = createScriptEditor(mount.current!, { toolbar: toolbar.current!, hints: hints.current! });
    const pages = attachPages(editor, ctx, (s) => showStatus(position.current, paper.current, s));
    const detachAutocomplete = attachAutocomplete(editor.view, { layout: () => pages.pagination().result });
    const scratchpadStore = attachScratchpad(editor);
    const focusStore = attachFocus(ctx, editor, () => {
      const s = pages.status();
      return `Page ${s.current} of ${s.total}`;
    });
    setFocus(focusStore);
    setScratchpad(scratchpadStore);
    const findController = attachFind(editor.view);
    setFind(findController);
    const navigatorStore = attachNavigator(editor, { layout: () => pages.pagination().result });
    setNavigator(navigatorStore);
    if (fake) window.__pageOneEditor = editor;
    // Hand the new editor the open script now (US-092-AC1). Waiting for the first click or key left the page
    // blank until then, and that first click landed on lines being replaced under it, so WebKit placed no caret.
    filesFor(ctx).attach(editor);
    return () => {
      if (window.__pageOneEditor === editor) delete window.__pageOneEditor;
      setNavigator(null);
      navigatorStore.destroy();
      setFind(null);
      findController.destroy();
      setFocus(null);
      focusStore.destroy();
      setScratchpad(null);
      scratchpadStore.destroy();
      detachAutocomplete();
      pages.destroy();
      editor.destroy();
    };
  }, [fake, ctx]);
  // Zoom scales the page frame only (US-030); the layout never sees it.
  const frameStyle = { '--zoom': zoom / 100 } as CSSProperties;
  return (
    <section className="view view-script" aria-label="Script">
      <h1 className="visually-hidden">Script</h1>
      <div className="script-toolbar" role="toolbar" aria-label="Formatting">
        <button
          type="button"
          className="nav-toggle"
          aria-label="Show scenes"
          aria-expanded={navOpen}
          aria-controls="scene-navigator"
          onClick={() => setNavOpen((o) => !o)}
        >
          Scenes
        </button>
        <div className="script-format" ref={toolbar} />
        <button type="button" className="find-button" onClick={() => find?.open()}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          Find
        </button>
        <label className="zoom-control">
          <span className="visually-hidden">Zoom</span>
          <select
            aria-label="Zoom"
            value={String(zoom)}
            onChange={(e) => void ctx.settings.set(ZOOM_SETTING, Number(e.target.value))}
          >
            {ZOOM_LEVELS.map((z) => (
              <option key={z} value={String(z)}>{`${z}%`}</option>
            ))}
          </select>
        </label>
        <button type="button" className="focus-button" onClick={() => void focus?.enter()}>
          Focus
        </button>
      </div>
      <FindBar find={find} />
      <div className="script-body">
        <Navigator store={navigator} open={navOpen} onClose={() => setNavOpen(false)} fold={{ memory: foldMemoryFor(ctx), key: scriptPath }} />
        <div className="script-scroll">
          <div className="page script-page" style={frameStyle} ref={mount} />
          {fake && (
            // Test probe kept for the shell's notice test (US-094-AC1); never shown with the real drivers.
            <textarea className="probe-editor" data-testid="probe-editor" aria-label="Test probe" spellCheck={false} />
          )}
        </div>
      </div>
      <Scratchpad store={scratchpad} settings={ctx.settings} />
      <FocusBar focus={focus} />
      <div className="script-status">
        <div className="page-position">
          <span role="status" aria-label="Page position" data-testid="page-status" ref={position} />
          <span className="paper-status" data-testid="paper-status" ref={paper} />
        </div>
        <div className="key-hints" data-testid="key-hints" aria-label="Next element" ref={hints} />
      </div>
    </section>
  );
}

const view: ViewDef = { id: 'script', label: 'Script', order: 10, inSwitcher: true, Component: needsScript(ScriptView, 'Script') };
export default view;
