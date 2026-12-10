// Find in the script (US-029): the find state, the highlights, and moving between matches.
// A view plugin with no plugin state, given to the existing editor view (as pages are).
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { findMatches, searchText, type Match } from './search';

export interface FindSnapshot {
  open: boolean;
  query: string;
  /** Index of the current match, or -1. */
  current: number;
  total: number;
  /** '' with no query; 'n of m'; or 'No results' (US-029-AC1, AC3). */
  status: string;
  /** Bumped when the bar should take focus. */
  focusRequest: number;
}

export interface FindController {
  open(): void;
  close(): void;
  setQuery(query: string): void;
  next(): void;
  previous(): void;
  snapshot(): FindSnapshot;
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

let active: FindController | null = null;
/** Find for the editor on screen, for menu commands. */
export const activeFind = (): FindController | null => active;

const isMod = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.altKey;

export function attachFind(view: EditorView): FindController {
  let open = false;
  let query = '';
  let current = -1;
  let focusRequest = 0;
  let cache: { doc: PMNode; query: string; open: boolean; matches: Match[] } | null = null;
  const listeners = new Set<() => void>();
  let snap: FindSnapshot | null = null;

  const found = (doc: PMNode = view.state.doc) => {
    if (cache && cache.doc === doc && cache.query === query && cache.open === open) return cache;
    cache = { doc, query, open, matches: open ? findMatches(doc, query) : [] };
    return cache;
  };

  const notify = () => {
    snap = null;
    listeners.forEach((l) => l());
  };

  const redraw = () => {
    view.setProps({});
    notify();
  };

  /** Selects match `i` in the script and scrolls to it. */
  const go = (i: number) => {
    const { matches } = found();
    const m = matches[i];
    if (!m) return;
    current = i;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, m.from, m.to)).scrollIntoView());
    redraw();
  };

  const step = (by: 1 | -1) => {
    if (!open) {
      controller.open();
      return;
    }
    const n = found().matches.length;
    if (n === 0) return; // US-029-AC3: nothing moves
    go(((current < 0 ? (by === 1 ? -1 : 0) : current) + by + n) % n);
  };

  const plugin = new Plugin({
    props: {
      decorations(state) {
        if (!open) return DecorationSet.empty;
        const f = found(state.doc);
        const cur = Math.min(current, f.matches.length - 1);
        return DecorationSet.create(
          state.doc,
          f.matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === cur ? 'find-match find-current' : 'find-match' })),
        );
      },
      handleKeyDown(_v, event) {
        if (!isMod(event)) return false;
        const k = event.key.toLowerCase();
        if (k === 'f' && !event.shiftKey) controller.open();
        else if (k === 'g') step(event.shiftKey ? -1 : 1);
        else return false;
        return true;
      },
    },
    view: () => ({
      update(v, prev) {
        if (open && v.state.doc !== prev.doc) {
          const n = found(v.state.doc).matches.length;
          if (current >= n) current = n - 1;
          notify();
        }
      },
    }),
  });
  view.setProps({ plugins: [...(view.props.plugins ?? []), plugin] });

  const controller: FindController = {
    open() {
      open = true;
      focusRequest += 1;
      redraw();
    },
    close() {
      open = false;
      current = -1;
      redraw();
      view.focus();
    },
    setQuery(q) {
      query = q;
      current = -1;
      const { matches } = found();
      if (matches.length === 0) {
        redraw();
        return;
      }
      // The first match at or after the cursor becomes current.
      const at = view.state.selection.from;
      const i = matches.findIndex((m) => m.from >= at);
      go(i === -1 ? 0 : i);
    },
    next: () => step(1),
    previous: () => step(-1),
    snapshot() {
      if (!snap) {
        const total = open ? found().matches.length : 0;
        const status = !open || !searchText(query) ? '' : total === 0 ? 'No results' : `${Math.max(current, 0) + 1} of ${total}`;
        snap = { open, query, current, total, status, focusRequest };
      }
      return snap;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      view.setProps({ plugins: (view.props.plugins ?? []).filter((p) => p !== plugin) });
      listeners.clear();
      if (active === controller) active = null;
    },
  };
  active = controller;
  return controller;
}
