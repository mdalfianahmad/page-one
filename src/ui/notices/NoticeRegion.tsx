import { useState, useSyncExternalStore } from 'react';
import { MAX_VISIBLE_NOTICES } from '../../core/constants';
import type { NoticeStore } from './store';
import './notices.css';

/** Fixed bottom-right region. A polite live region; nothing in it takes focus by itself. */
export function NoticeRegion({ store }: { store: NoticeStore }) {
  const notices = useSyncExternalStore(store.subscribe, store.list, store.list);
  const [expanded, setExpanded] = useState(false);
  const hidden = expanded ? 0 : Math.max(0, notices.length - MAX_VISIBLE_NOTICES);
  // The newest notices stay visible; older ones collapse into "+n more".
  const visible = notices.slice(hidden);
  return (
    <div className="notice-region" data-testid="notice-region" role="status" aria-live="polite" aria-relevant="additions text">
      {hidden > 0 && (
        <button type="button" className="notice-more" onClick={() => setExpanded(true)}>
          +{hidden} more
        </button>
      )}
      {visible.map((n) => (
        <div key={n.id} className={`notice notice-${n.tone ?? 'info'}`}>
          <span className="notice-text">{n.text}</span>
          {n.action && (
            <button type="button" className="notice-action" onClick={n.action.run}>
              {n.action.label}
            </button>
          )}
          <button
            type="button"
            className="notice-close"
            aria-label={`Dismiss notice: ${n.text}`}
            onClick={() => {
              store.dismiss(n.id);
              if (store.list().length <= MAX_VISIBLE_NOTICES) setExpanded(false);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
