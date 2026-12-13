// The suggestion list (US-105-AC1, US-106-AC2): every piece of text is a text node, never markup.
import { useSyncExternalStore, type RefObject } from 'react';
import type { SuggestionItem, SuggestionsStore } from '../types';
import { diffLines, prefixed } from './diff';
import { PANEL_TEXT } from './text';

function Preview({ item }: { item: SuggestionItem }) {
  if (item.suggestion.kind === 'scene_body') {
    return (
      <pre className="assistant-preview assistant-diff" aria-label="Changes">
        {diffLines(item.before, item.after).map((l, i) => (
          <span key={i} className={`diff-line diff-${l.op}`} data-diff={l.op}>
            {prefixed(l)}
          </span>
        ))}
      </pre>
    );
  }
  return (
    <div className="assistant-preview assistant-pair">
      <div className="pair-label">{PANEL_TEXT.before}</div>
      {item.before ? <pre className="pair-text">{item.before}</pre> : <p className="pair-none">{PANEL_TEXT.none}</p>}
      <div className="pair-label">{PANEL_TEXT.after}</div>
      <pre className="pair-text">{item.after}</pre>
    </div>
  );
}

function Card({ item, store, onDone }: { item: SuggestionItem; store: SuggestionsStore; onDone(): void }) {
  const stale = item.status === 'stale';
  const id = item.suggestion.id;
  return (
    <article className={`assistant-card${stale ? ' is-stale' : ''}`} aria-label={item.label} data-suggestion={id}>
      <div className="card-head">
        <span className="card-label">{item.label}</span>
        <span className="status-chip">{PANEL_TEXT.source}</span>
        {stale && <span className="status-chip status-no_scenes">{PANEL_TEXT.staleChip}</span>}
      </div>
      {stale && <p className="card-stale">{PANEL_TEXT.stale}</p>}
      {item.suggestion.note && <p className="card-note">{item.suggestion.note}</p>}
      <Preview item={item} />
      <div className="card-actions">
        <button
          type="button"
          className="primary"
          disabled={stale}
          onClick={() => {
            store.accept(id);
            onDone();
          }}
        >
          {PANEL_TEXT.accept}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            store.reject(id);
            onDone();
          }}
        >
          {PANEL_TEXT.reject}
        </button>
      </div>
    </article>
  );
}

export function Suggestions({ store, headingRef }: { store: SuggestionsStore; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const items = useSyncExternalStore(store.subscribe, store.items, store.items);
  const pending = items.filter((i) => i.status === 'pending').length;
  // After Accept or Reject the card is gone; keep the keyboard in the panel.
  const onDone = () => headingRef.current?.focus();
  return (
    <section className="assistant-section" aria-labelledby="assistant-suggestions-label">
      <div className="section-head">
        <h3 id="assistant-suggestions-label" className="section-label" tabIndex={-1} ref={headingRef}>
          {PANEL_TEXT.suggestions(items.length)}
        </h3>
        <button
          type="button"
          className="primary"
          disabled={pending === 0}
          onClick={() => {
            store.acceptAll(); // shows "<a> accepted, <s> stale" itself (M2)
            onDone();
          }}
        >
          {PANEL_TEXT.acceptAll}
        </button>
      </div>
      <p className="assistant-hint">{PANEL_TEXT.memory}</p>
      {items.length === 0 ? (
        <p className="assistant-empty">{PANEL_TEXT.empty}</p>
      ) : (
        <div className="assistant-cards">
          {items.map((i) => (
            <Card key={i.suggestion.id} item={i} store={store} onDone={onDone} />
          ))}
        </div>
      )}
    </section>
  );
}
