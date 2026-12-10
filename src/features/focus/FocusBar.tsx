// The bottom bar of focus mode (DESIGN.md: Focus mode): element, page, and "Esc Exit focus".
import { useSyncExternalStore } from 'react';
import type { FocusStore } from './store';
import './focus.css';

const NONE = () => () => {};

export function FocusBar({ focus }: { focus: FocusStore | null }) {
  const on = useSyncExternalStore(focus?.subscribe ?? NONE, () => focus?.active() ?? false);
  const shown = useSyncExternalStore(focus?.subscribe ?? NONE, () => focus?.barShown() ?? true);
  const info = useSyncExternalStore(focus?.subscribe ?? NONE, () => focus?.info() ?? null);
  if (!focus || !on || !info) return null;
  return (
    <section className="focus-bar" aria-label="Focus bar" hidden={!shown}>
      <span className="focus-info">
        <span className="focus-element">{info.element}</span>
        {' · '}
        {info.page}
      </span>
      <button type="button" className="focus-exit" aria-label="Exit focus" onClick={() => void focus.exit()}>
        <kbd>Esc</kbd> Exit focus
      </button>
    </section>
  );
}
