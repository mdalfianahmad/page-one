// The autocomplete list in the script editor (US-025). A view plugin with no plugin state, so it can be
// given to an existing editor view (as pages are). What it keeps between updates is only which line the
// list is open on, the highlighted row, and the ids of lines left part-typed; never a list of names.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { BlockId, Doc, ElementType, LayoutResult } from '../../core/model';
import { toModel } from '../editor';
import { ownStep } from '../editor/history';
import { acceptText, suggest, type Part } from './suggest';

export interface AutocompleteHost {
  /** The layout of the editor's document, for the scene data read through src/core/derive. */
  layout(): LayoutResult;
}

interface Line {
  node: PMNode;
  pos: number;
  id: BlockId | null;
}

function lineAt(state: EditorState): Line | null {
  const $h = state.selection.$head;
  if ($h.depth < 1) return null;
  const node = $h.node(1);
  if (node.type.name !== 'element') return null;
  return { node, pos: $h.before(1), id: (node.attrs.id as BlockId | null) ?? null };
}

const BASE: Doc = { titlePage: [], blocks: [], paper: null, scratchpad: '', eol: '\n', diagnostics: [] };
const models = new WeakMap<PMNode, Doc>();
function modelOf(doc: PMNode): Doc {
  let m = models.get(doc);
  if (!m) {
    m = toModel(doc, BASE);
    models.set(doc, m);
  }
  return m;
}

export function autocompletePlugin(host: AutocompleteHost): Plugin {
  let open = false;
  let lineId: BlockId | null = null;
  let selected = 0;
  /** Lines edited since they were last finished with Enter or an accepted suggestion (US-025-AC6). */
  const unfinished = new Set<BlockId>();
  /** The list on screen: its part and rows, or null. */
  let shown: { part: Part; items: string[]; line: Line } | null = null;
  let suppress: 'close' | 'reopen' | null = null;
  let list: HTMLUListElement | null = null;

  function compute(state: EditorState): typeof shown {
    if (!open || !state.selection.empty) return null;
    const line = lineAt(state);
    if (!line || state.selection.$head.parentOffset !== line.node.content.size) return null;
    const exclude = new Set(unfinished);
    if (line.id) exclude.add(line.id);
    const s = suggest(line.node.attrs.type as ElementType, line.node.textContent, { doc: modelOf(state.doc), layout: host.layout(), exclude });
    return s ? { ...s, line } : null;
  }

  function render(view: EditorView) {
    if (!shown) {
      list?.remove();
      list = null;
      return;
    }
    if (!list) {
      list = document.createElement('ul');
      list.className = 'autocomplete-list';
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', 'Suggestions');
      list.addEventListener('mousedown', (e) => {
        const row = (e.target as HTMLElement).closest<HTMLElement>('[role="option"]');
        if (!row) return;
        e.preventDefault(); // keeps the cursor in the script
        selected = Number(row.dataset.index);
        accept(view, false);
      });
      (view.dom.parentElement ?? document.body).append(list);
    }
    selected = Math.min(selected, shown.items.length - 1);
    list.replaceChildren(
      ...shown.items.map((v, i) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.dataset.index = String(i);
        li.setAttribute('aria-selected', String(i === selected));
        li.textContent = v;
        return li;
      }),
    );
    try {
      const c = view.coordsAtPos(view.state.selection.head);
      list.style.left = `${Math.round(c.left)}px`;
      list.style.top = `${Math.round(c.bottom + 4)}px`;
    } catch {
      // No layout (a test DOM): the list keeps its last position.
    }
  }

  function close(view: EditorView) {
    open = false;
    shown = null;
    render(view);
  }

  /** Puts the highlighted suggestion into the line. Returns whether it finished the line. */
  function accept(view: EditorView, viaKey: boolean): boolean {
    if (!shown) return false;
    const { part, items, line } = shown;
    const { text, completes } = acceptText(part.kind, items[selected] ?? items[0]!);
    const from = line.pos + 1 + part.from;
    const to = line.pos + 1 + line.node.content.size;
    const tr = view.state.tr.insertText(text, from, to);
    tr.setSelection(TextSelection.create(tr.doc, from + text.length));
    suppress = completes ? 'close' : 'reopen';
    view.dispatch(ownStep(tr).scrollIntoView());
    if (completes && line.id) unfinished.delete(line.id);
    if (!viaKey) view.focus();
    return completes;
  }

  return new Plugin({
    props: {
      handleKeyDown(view, event) {
        if (event.isComposing) return false;
        if (shown) {
          if (event.key === 'Escape') {
            close(view);
            return true;
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const n = shown.items.length;
            selected = (selected + (event.key === 'ArrowDown' ? 1 : n - 1)) % n;
            render(view);
            return true;
          }
          if (event.key === 'Tab' && !event.shiftKey) {
            // Tab only accepts: the line keeps its element (no Tab transition on an open list).
            accept(view, true);
            return true;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            // A value that finishes the line lets Enter go on to its one element transition; a heading
            // opening or location stays on the line so the next part can be typed.
            return !accept(view, true);
          }
          return false;
        }
        if (event.key === 'Enter') {
          // Enter finishes the line: its text is now a full value (US-025-AC6).
          const line = lineAt(view.state);
          if (line?.id) unfinished.delete(line.id);
        }
        return false;
      },
    },
    view() {
      return {
        update(v, prev) {
          const before = lineAt(prev);
          const now = lineAt(v.state);
          const typed = !!now && !!before && now.id === before.id && v.state.doc !== prev.doc && now.node.textContent !== before.node.textContent;
          if (typed && now.id) unfinished.add(now.id);
          if (suppress) {
            open = suppress === 'reopen';
            suppress = null;
            selected = 0;
          } else if (typed) {
            if (!open || lineId !== now.id) selected = 0;
            open = true;
          } else if ((now?.id ?? null) !== lineId) {
            open = false;
          }
          lineId = now?.id ?? null;
          shown = compute(v.state);
          render(v);
        },
        destroy() {
          list?.remove();
          list = null;
        },
      };
    },
  });
}

/** Gives the editor view its autocomplete list. Returns a function that takes it away. */
export function attachAutocomplete(view: EditorView, host: AutocompleteHost): () => void {
  const plugin = autocompletePlugin(host);
  view.setProps({ plugins: [...(view.props.plugins ?? []), plugin] });
  return () => view.setProps({ plugins: (view.props.plugins ?? []).filter((p) => p !== plugin) });
}
