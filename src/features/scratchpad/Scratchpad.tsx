// The scratchpad panel under the page (US-061): loose notes kept with the script. It collapses,
// expands, and resizes (drag the top edge, or arrow keys on it); that state is a setting.
import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import type { SettingsStore } from '../../app/settingsStore';
import { clampHeight, isPanelState, PANEL_DEFAULT, PANEL_MAX, PANEL_MIN, PANEL_STEP, SCRATCHPAD_PANEL_SETTING, type PanelState } from './settings';
import type { ScratchpadStore } from './store';
import './scratchpad.css';

const NONE = () => () => {};

function usePanel(settings: SettingsStore): PanelState {
  const v = useSyncExternalStore(settings.subscribe, () => settings.get(SCRATCHPAD_PANEL_SETTING));
  return isPanelState(v) ? v : PANEL_DEFAULT;
}

export function Scratchpad({ store, settings }: { store: ScratchpadStore | null; settings: SettingsStore }) {
  const text = useSyncExternalStore(store?.subscribe ?? NONE, () => store?.text() ?? '');
  const ready = useSyncExternalStore(store?.subscribe ?? NONE, () => store?.ready() ?? false);
  const saved = usePanel(settings);
  // While dragging, the height follows the pointer; it is saved once, on release.
  const [dragging, setDragging] = useState<number | null>(null);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const height = dragging ?? saved.height;
  const save = (next: PanelState) => void settings.set(SCRATCHPAD_PANEL_SETTING, { collapsed: next.collapsed, height: next.height });

  const onKeyDown = (e: KeyboardEvent) => {
    const to: Record<string, number> = {
      ArrowUp: saved.height + PANEL_STEP,
      ArrowDown: saved.height - PANEL_STEP,
      Home: PANEL_MIN,
      End: PANEL_MAX,
    };
    if (!(e.key in to)) return;
    e.preventDefault();
    save({ collapsed: false, height: clampHeight(to[e.key]!) });
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag.current = { y: e.clientY, height: saved.height };
    const move = (ev: globalThis.PointerEvent) => {
      if (drag.current) setDragging(clampHeight(drag.current.height + drag.current.y - ev.clientY));
    };
    const up = (ev: globalThis.PointerEvent) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      const start = drag.current;
      drag.current = null;
      setDragging(null);
      if (start) save({ collapsed: false, height: clampHeight(start.height + start.y - ev.clientY) });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };

  const open = !saved.collapsed;
  return (
    <section className="scratchpad" aria-label="Scratchpad panel" style={open ? { height: `${height}px` } : undefined}>
      {open && (
        <div
          className="scratchpad-resize"
          role="separator"
          aria-label="Resize scratchpad"
          aria-orientation="horizontal"
          aria-valuemin={PANEL_MIN}
          aria-valuemax={PANEL_MAX}
          aria-valuenow={height}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
        />
      )}
      <div className="scratchpad-head">
        <span className="scratchpad-label">Scratchpad</span>
        <button
          type="button"
          className="scratchpad-toggle"
          aria-label={open ? 'Collapse scratchpad' : 'Expand scratchpad'}
          aria-expanded={open}
          onClick={() => save({ collapsed: open, height: saved.height })}
        >
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={open ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'} />
          </svg>
        </button>
      </div>
      {open && (
        <textarea
          className="scratchpad-text"
          aria-label="Scratchpad"
          spellCheck={false}
          disabled={!ready}
          value={text}
          onChange={(e) => store?.set(e.target.value)}
        />
      )}
    </section>
  );
}
