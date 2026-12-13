// The AI assistant panel (DESIGN.md "AI assistant panel"; PRD US-100, US-105, US-106): a side panel over
// the right of the window, never modal. Mounted once in App; shown when the writer opens it.
import { useEffect, useRef, useState } from 'react';
import type { AppContext } from '../../../app/types';
import { suggestionsFor } from '../store';
import { Connection } from './Connection';
import { Applied } from './Applied';
import { useAppliedNotice, useSuggestionsNotice } from './notice';
import { onOpenAssistantPanel } from './open';
import { Suggestions } from './Suggestions';
import { PANEL_TEXT } from './text';
import './panel.css';

export function AssistantPanel({ ctx }: { ctx: AppContext }) {
  const [open, setOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const store = suggestionsFor(ctx);
  useSuggestionsNotice(store, ctx.notices);
  useAppliedNotice(store, ctx.notices);

  useEffect(
    () =>
      onOpenAssistantPanel(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !active.closest('.assistant-panel')) back.current = active;
        setOpen(true);
        setFocusTick((t) => t + 1);
      }),
    [],
  );
  // Focus moves into the panel only when the writer opened it (never when a suggestion arrives).
  useEffect(() => {
    if (focusTick > 0) closeRef.current?.focus();
  }, [focusTick]);

  const close = () => {
    setOpen(false);
    const to = back.current;
    back.current = null;
    if (to?.isConnected) to.focus();
  };

  if (!open) return null;
  return (
    <aside
      className="assistant-panel"
      role="region"
      aria-label={PANEL_TEXT.title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          close();
        }
      }}
    >
      <div className="assistant-head">
        <h2>{PANEL_TEXT.title}</h2>
        <button type="button" className="secondary" ref={closeRef} onClick={close}>
          {PANEL_TEXT.close}
        </button>
      </div>
      <Connection ctx={ctx} />
      <Suggestions store={store} headingRef={headingRef} />
      <Applied store={store} />
    </aside>
  );
}
