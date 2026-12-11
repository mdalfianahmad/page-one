// File > New script… (Mod+N): the New script form in a plain panel over the bottom-left of the window,
// from any view, with or without a script open. Never modal: Esc or Close puts focus back where it was.
// It closes once a script is created; a cancelled name dialog leaves it open.
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { AppContext } from '../../app/types';
import { filesFor } from './controller';
import { NewScriptForm } from './NewScriptForm';
import './new-script.css';

let open: { root: Root; host: HTMLElement; back: HTMLElement | null } | null = null;

export function closeNewScriptPanel(): void {
  if (!open) return;
  const { root, host, back } = open;
  open = null;
  root.unmount();
  host.remove();
  if (back?.isConnected) back.focus();
}

export function showNewScriptPanel(ctx: AppContext): void {
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  closeNewScriptPanel();
  const files = filesFor(ctx);
  const before = files.state().path;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  open = { root, host, back };
  flushSync(() =>
    root.render(
      <section
        className="new-script-panel"
        role="region"
        aria-label="New script"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeNewScriptPanel();
          }
        }}
      >
        <div className="new-script-head">
          <h2>New script</h2>
          <button type="button" onClick={closeNewScriptPanel}>
            Close
          </button>
        </div>
        <NewScriptForm
          ctx={ctx}
          focusFirst
          onCreate={() => {
            if (files.state().path !== before) closeNewScriptPanel();
          }}
        />
      </section>,
    ),
  );
}
