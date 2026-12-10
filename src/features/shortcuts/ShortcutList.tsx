// The shortcut list panel: a plain panel over the bottom-left of the window, never modal. Focus moves to
// its Close button so the keyboard can read and close it; Esc or Close puts focus back where it was.
import { createRoot, type Root } from 'react-dom/client';
import type { AppContext } from '../../app/types';
import { commands } from '../../app/registries';
import { shortcutList, type ShortcutRow } from './index';
import './shortcuts.css';

function ShortcutList({ rows, onClose }: { rows: ShortcutRow[]; onClose(): void }) {
  return (
    <section
      className="shortcut-list"
      role="region"
      aria-label="Keyboard shortcuts"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="shortcut-head">
        <h2>Keyboard shortcuts</h2>
        <button type="button" className="shortcut-close" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>
                <kbd>{r.keys}</kbd>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

let open: { root: Root; host: HTMLElement; back: HTMLElement | null } | null = null;

export function closeShortcutList(): void {
  if (!open) return;
  const { root, host, back } = open;
  open = null;
  root.unmount();
  host.remove();
  back?.focus();
}

/** Shows the list for the platform the app runs on. Showing it again refreshes it. */
export async function showShortcutList(ctx: AppContext): Promise<void> {
  const rows = shortcutList(commands(), await ctx.platform.window.os());
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  closeShortcutList();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  open = { root, host, back };
  const { flushSync } = await import('react-dom');
  flushSync(() => root.render(<ShortcutList rows={rows} onClose={closeShortcutList} />));
}
