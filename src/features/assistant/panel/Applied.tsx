// US-108-AC7: what the assistant changed at once ("Let AI write without asking"), by label only. Every piece
// of text is a text node. Kept until another script is opened or the app quits, as suggestions are.
import { useSyncExternalStore } from 'react';
import type { SuggestionsStore } from '../types';
import { PANEL_TEXT } from './text';

export function Applied({ store }: { store: SuggestionsStore }) {
  const list = useSyncExternalStore(store.subscribe, store.applied, store.applied);
  if (list.length === 0) return null;
  const title = PANEL_TEXT.applied(list.length);
  return (
    <section className="assistant-section" aria-labelledby="assistant-applied-label">
      <h3 id="assistant-applied-label" className="section-label">
        {title}
      </h3>
      <ul className="assistant-applied" aria-label={title}>
        {list.map((i) => (
          <li key={i.id} className="applied-item" data-applied={i.id}>
            <span className="card-label">{i.label}</span>
            <span className="status-chip">{PANEL_TEXT.appliedChip}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
