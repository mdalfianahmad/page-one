// Focus mode (US-062, US-063): the window goes full screen through the `window` driver and shows only
// the page and a bottom bar. It is never stored: nothing here reads or writes settings, and the mode
// lives only in this store and the `data-focus` attribute on the root element.
import { Plugin } from 'prosemirror-state';
import type { AppContext } from '../../app/types';
import type { ScriptEditor } from '../editor';
import { ELEMENT_LABELS } from '../editor';
import type { ElementType } from '../../core/model';
import { FOCUS_BAR_HIDE_MS } from '../../core/constants';
import type { TimerHandle, WindowBounds } from '../../platform';

export interface FocusInfo {
  element: string;
  page: string;
}

export interface FocusStore {
  active(): boolean;
  /** False while the bar is hidden by typing (US-062-AC4). */
  barShown(): boolean;
  info(): FocusInfo;
  enter(): Promise<void>;
  /** Leaves focus mode: the window returns to its size and position from before. */
  exit(): Promise<void>;
  toggle(): Promise<void>;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

/**
 * Space kept clear below the cursor line in focus mode: the bar sits 20px from the bottom and is about 46px
 * high (focus.css), so the editor scrolls the line being typed to stay above it rather than behind it.
 */
export const FOCUS_BAR_CLEARANCE_PX = 80;
/** ProseMirror's defaults: scroll when the cursor leaves the view (threshold 0), leaving a 5px margin. */
const DEFAULT_SCROLL = { scrollThreshold: 0, scrollMargin: 5 };
/** In focus mode the cursor counts as out of view once it is behind the bar, and is scrolled to above it. */
const FOCUS_SCROLL = {
  scrollThreshold: { top: 0, left: 0, right: 0, bottom: FOCUS_BAR_CLEARANCE_PX },
  scrollMargin: { top: 5, left: 5, right: 5, bottom: FOCUS_BAR_CLEARANCE_PX },
};

let current: FocusStore | null = null;
/** Focus mode of the Script view on screen, for menu commands. */
export const activeFocus = (): FocusStore | null => current;

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);
const isMod = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.altKey;
export const isFocusShortcut = (e: KeyboardEvent) => isMod(e) && e.shiftKey && e.key.toLowerCase() === 'f';

export function attachFocus(ctx: AppContext, editor: ScriptEditor, page: () => string): FocusStore {
  const win = ctx.platform.window;
  const root = document.documentElement;
  const listeners = new Set<() => void>();
  let on = false;
  let shown = true;
  let before: WindowBounds | null = null;
  /** Whether the window has been seen full screen since focus mode began (US-063-MC1, see onResize). */
  let seenFull = false;
  let hideTimer: TimerHandle | null = null;
  const clock = ctx.platform.clock;
  let busy: Promise<void> = Promise.resolve();
  let info: FocusInfo = { element: '', page: '' };
  const read = (): FocusInfo => {
    const type = editor.view.state.selection.$head.parent.attrs.type as ElementType | undefined;
    const element = type ? ELEMENT_LABELS[type] : '';
    const p = page();
    return info.element === element && info.page === p ? info : (info = { element, page: p });
  };
  const notify = () => listeners.forEach((l) => l());
  // The bar's element and page follow the cursor.
  const plugin = new Plugin({ view: () => ({ update: () => on && notify() }) });
  editor.view.setProps({ plugins: [...(editor.view.props.plugins ?? []), plugin] });

  const stopTimer = () => {
    if (hideTimer !== null) clock.clearTimer(hideTimer);
    hideTimer = null;
  };
  /** US-062-AC4: typing hides the bar after FOCUS_BAR_HIDE_MS; the timer runs from the first key. */
  const typed = () => {
    if (!on || !shown || hideTimer !== null) return;
    hideTimer = clock.setTimer(FOCUS_BAR_HIDE_MS, () => {
      hideTimer = null;
      shown = false;
      notify();
    });
  };
  const moved = () => {
    if (!on) return;
    stopTimer();
    if (!shown) {
      shown = true;
      notify();
    }
  };

  /** One window change at a time, in order. */
  const queue = (step: () => Promise<void>) => (busy = busy.then(step, step));

  const store: FocusStore = {
    active: () => on,
    barShown: () => shown,
    info: read,
    enter: () =>
      queue(async () => {
        if (on) return;
        on = true;
        shown = true;
        root.dataset.focus = 'on';
        editor.view.setProps(FOCUS_SCROLL);
        notify();
        try {
          before = await win.getBounds();
        } catch {
          before = null;
        }
        await win.setFullscreen(true);
        seenFull = await isFull();
      }),
    exit: () =>
      queue(async () => {
        if (!on) return;
        on = false;
        stopTimer();
        delete root.dataset.focus;
        editor.view.setProps(DEFAULT_SCROLL);
        notify();
        await win.setFullscreen(false);
        if (before) await win.setBounds(before);
        before = null;
      }),
    toggle: () => (on ? store.exit() : store.enter()),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      unregisterQuit();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keydown', onEscape, true);
      document.removeEventListener('mousemove', moved);
      window.removeEventListener('resize', onResize);
      stopTimer();
      if (on) delete root.dataset.focus;
      on = false;
      listeners.clear();
      if (current === store) current = null;
    },
  };

  const isFull = () => win.isFullscreen().catch(() => false);
  /** Focus mode ended by the window leaving full screen on its own: the window is already normal. */
  const left = () => {
    on = false;
    seenFull = false;
    stopTimer();
    delete root.dataset.focus;
    before = null;
    notify();
  };
  /**
   * US-063-MC1: the operating system's own full-screen exit (green button, F11-style) resizes the webview.
   * On a resize, the `window` driver says whether the window is still full screen. Only a change from full
   * screen to not full screen ends focus mode, so resizes during the entry animation (when the window may
   * not yet report full screen) do not. The window is left as the operating system put it.
   */
  function onResize() {
    if (!on) return;
    void queue(async () => {
      if (!on) return;
      if (await isFull()) seenFull = true;
      else if (seenFull) left();
    });
  }

  /** US-063-AC2: an open autocomplete list takes Esc first; only the next Esc leaves focus mode. */
  const suggesting = () => document.querySelector('.autocomplete-list[role="listbox"]') !== null;

  // Capture phase: decided before the editor's own keys (its keymap also binds Esc).
  function onEscape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !on || e.defaultPrevented || suggesting()) return;
    e.preventDefault();
    e.stopPropagation();
    void store.exit();
  }
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented) return;
    if (isFocusShortcut(e)) {
      e.preventDefault();
      void store.toggle();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !MODIFIERS.has(e.key) && e.key !== 'Escape') typed();
  }
  document.addEventListener('keydown', onEscape, true);
  // US-063-AC3: quitting in focus mode leaves the window at its normal size, so the next launch opens
  // in the normal view (focus mode itself is never stored).
  const unregisterQuit = ctx.lifecycle.registerBeforeQuit('focus', () => store.exit());
  document.addEventListener('keydown', onKey);
  document.addEventListener('mousemove', moved);
  window.addEventListener('resize', onResize);
  current = store;
  return store;
}
