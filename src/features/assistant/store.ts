// The suggestions store (CONTRACTS.md 11.8): pending suggestions for the open script, in memory only.
// Staleness compares anchor text, synchronously, against the document in the editor now.
import { Plugin } from 'prosemirror-state';
import type { AppContext } from '../../app/types';
import { beats, scenes } from '../../core/derive';
import type { Doc } from '../../core/model';
import type { ScriptEditor } from '../editor';
import { filesFor } from '../files/controller';
import { applyOutside } from '../outside/apply';
import { applySuggestion, isStale, NO_LAYOUT } from './anchors';
import { openEditor } from './document';
import { acceptAllText, LABELS } from './text';
import type { Suggestion, SuggestionItem, SuggestionsStore } from './types';

/** Suggestion fields given at creation; the store adds the id and sequence number. */
export type NewSuggestion = Suggestion extends infer S ? (S extends Suggestion ? Omit<S, 'id' | 'seq' | 'source'> : never) : never;

interface Entry {
  suggestion: Suggestion;
  label: string;
  before: string;
  after: string;
}

interface Internal extends SuggestionsStore {
  add(s: NewSuggestion, preview: { label: string; before: string; after: string }): Suggestion;
  /** Pending and stale together. */
  count(): number;
}

const all = new WeakMap<AppContext, Internal>();

export function suggestionsFor(ctx: AppContext): SuggestionsStore {
  return internal(ctx);
}

/** The store with the creating side the request handler uses. */
export function internal(ctx: AppContext): Internal {
  let s = all.get(ctx);
  if (!s) {
    s = createStore(ctx);
    all.set(ctx, s);
  }
  return s;
}

/** What the suggestion changes, with the scene and beat numbers in `model` now; null when its anchor is gone. */
export function labelOf(model: Doc, s: Pick<Suggestion, 'kind' | 'anchor'> & { where?: string }): string | null {
  const a = s.anchor;
  if (a.kind === 'end') return LABELS.beat_end();
  const list = a.kind === 'scene' ? scenes(model, NO_LAYOUT) : beats(model, NO_LAYOUT);
  const n = list.find((x) => x.id === a.id)?.number;
  if (n === undefined) return null;
  switch (s.kind) {
    case 'scene_body':
      return LABELS.scene_body(n);
    case 'new_scene':
      return a.kind === 'scene' ? LABELS.new_scene_after(n) : LABELS.new_scene_in_beat(n);
    case 'scene_summary':
      return LABELS.scene_summary(n);
    case 'beat':
      return LABELS.beat_before(n);
    case 'scene_heading':
      return LABELS.scene_heading(n);
  }
}

function createStore(ctx: AppContext): Internal {
  const entries: Entry[] = [];
  const listeners = new Set<() => void>();
  let counter = 0;
  let version = 0;
  let cache: { doc: unknown; version: number; items: readonly SuggestionItem[] } | null = null;
  let attached: { editor: ScriptEditor; plugin: Plugin } | null = null;
  let signature = '';

  const notify = () => listeners.forEach((l) => l());
  /** The log gets the kind only: never the suggestion's text or note (US-107-AC1). */
  const log = (action: 'created' | 'accepted' | 'rejected' | 'stale', s: Suggestion) =>
    void ctx.platform.log.event({ type: 'suggestion', action, kind: s.kind });
  const changed = () => {
    version++;
    signature = sign(items());
    notify();
  };
  const sign = (list: readonly SuggestionItem[]) => list.map((i) => `${i.suggestion.id}:${i.status}:${i.label}`).join('|');

  /** Re-checks on every document change (typing, an outside change, an accepted suggestion, undo). */
  function onDocument() {
    if (!entries.length) return;
    const next = sign(items());
    if (next !== signature) {
      signature = next;
      notify();
    }
  }

  function attach() {
    const ed = openEditor(ctx);
    if (!ed || attached?.editor === ed) return;
    if (attached) {
      const { editor, plugin } = attached;
      try {
        editor.view.setProps({ plugins: (editor.view.props.plugins ?? []).filter((p) => p !== plugin) });
      } catch {
        // that editor is gone
      }
    }
    const plugin = new Plugin({ view: () => ({ update: onDocument }) });
    ed.view.setProps({ plugins: [...(ed.view.props.plugins ?? []), plugin] });
    attached = { editor: ed, plugin };
  }

  function items(): readonly SuggestionItem[] {
    attach();
    const ed = openEditor(ctx);
    const key = ed ? ed.view.state.doc : null;
    if (cache && cache.doc === key && cache.version === version) return cache.items;
    const model = ed ? ed.model() : null;
    const list = entries.map((e): SuggestionItem => {
      const stale = model ? isStale(model, e.suggestion) : true;
      const label = (model && labelOf(model, e.suggestion)) || e.label;
      e.label = label;
      return { suggestion: e.suggestion, status: stale ? 'stale' : 'pending', label, before: e.before, after: e.after };
    });
    cache = { doc: key, version, items: list };
    return list;
  }

  // Suggestions belong to one open script: opening or creating another, or the start screen, discards them.
  let path = filesFor(ctx).state().path;
  filesFor(ctx).subscribe(() => {
    const now = filesFor(ctx).state().path;
    if (now === path) return;
    path = now;
    store.clear();
  });

  const store: Internal = {
    items,
    subscribe(listener) {
      attach();
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    accept(id) {
      const i = entries.findIndex((e) => e.suggestion.id === id);
      if (i < 0) return 'missing';
      const s = entries[i]!.suggestion;
      const ed = openEditor(ctx);
      // Checked against the document now, whatever a panel last showed (US-106-AC3).
      const next = ed && !filesFor(ctx).state().readOnly ? applySuggestion(ed.model(), s) : null;
      if (!ed || !next) {
        log('stale', s);
        return 'stale';
      }
      entries.splice(i, 1);
      log('accepted', s);
      applyOutside(ed.view, next); // paragraph-level edits, one transaction, one undo step
      changed();
      return 'accepted';
    },
    reject(id) {
      const i = entries.findIndex((e) => e.suggestion.id === id);
      if (i < 0) return;
      const [e] = entries.splice(i, 1);
      log('rejected', e!.suggestion);
      changed();
    },
    acceptAll() {
      let accepted = 0;
      let stale = 0;
      for (const id of entries.map((e) => e.suggestion.id)) {
        if (store.accept(id) === 'accepted') accepted++;
        else stale++;
      }
      ctx.notices.show({ key: 'assistant-accept-all', text: acceptAllText(accepted, stale) });
      return { accepted, stale };
    },
    clear() {
      if (!entries.length) return;
      entries.length = 0;
      changed();
    },
    add(input, preview) {
      counter++;
      const suggestion = { ...input, id: `a${counter}`, seq: counter, source: 'ai_assistant' } as Suggestion;
      entries.push({ suggestion, ...preview });
      log('created', suggestion);
      changed();
      return suggestion;
    },
    count: () => entries.length,
  };
  return store;
}
