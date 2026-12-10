// The find bar under the Script view's toolbar (US-029). Appearance: DESIGN.md → Script (Find on the toolbar).
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { FindController } from './controller';

const CLOSED = { open: false, query: '', current: -1, total: 0, status: '', focusRequest: 0 };
const noop = () => () => {};

export function FindBar({ find }: { find: FindController | null }) {
  const s = useSyncExternalStore(find ? find.subscribe : noop, () => (find ? find.snapshot() : CLOSED));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (s.open && s.focusRequest) {
      input.current?.focus();
      input.current?.select();
    }
  }, [s.open, s.focusRequest]);
  if (!find || !s.open) return null;
  return (
    <div className="find-bar" role="search" aria-label="Find in script">
      <input
        ref={input}
        type="text"
        aria-label="Find text"
        placeholder="Find"
        spellCheck={false}
        value={s.query}
        onChange={(e) => find.setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) find.previous();
            else find.next();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            find.close();
          } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
            e.preventDefault();
            if (e.shiftKey) find.previous();
            else find.next();
          }
        }}
      />
      <span className="find-status" role="status" aria-live="polite">
        {s.status}
      </span>
      <button type="button" aria-label="Previous match" onClick={() => find.previous()}>
        ↑
      </button>
      <button type="button" aria-label="Next match" onClick={() => find.next()}>
        ↓
      </button>
      <button type="button" aria-label="Close find" onClick={() => find.close()}>
        ×
      </button>
    </div>
  );
}
