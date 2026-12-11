import { useEffect, useState } from 'react';
import { formatShortcut } from '../features/shortcuts';
import type { OsName } from '../platform/types';
import type { Menu } from './menus';
import type { AppContext } from './types';

/** In-window menus built from the command registry. Plain popovers, never modal. */
export function MenuBar({ menus, ctx }: { menus: Menu[]; ctx: AppContext }) {
  const [open, setOpen] = useState<string | null>(null);
  // Shortcuts are written the way the platform writes them (⌘S on macOS, Ctrl+S elsewhere), as in the
  // shortcut list. Until the platform is known, no keycap is shown rather than the raw `Mod+S` form.
  const [os, setOs] = useState<OsName | null>(null);
  useEffect(() => {
    let live = true;
    void ctx.platform.window.os().then((name) => live && setOs(name));
    return () => {
      live = false;
    };
  }, [ctx]);
  return (
    <nav className="menubar" aria-label="Menus">
      {menus.map((m) => (
        <div key={m.id} className="menu">
          <button
            type="button"
            className="menu-button"
            aria-expanded={open === m.id}
            aria-controls={`menu-${m.id}`}
            onClick={() => setOpen(open === m.id ? null : m.id)}
          >
            {m.label}
          </button>
          {open === m.id && (
            <ul id={`menu-${m.id}`} className="menu-list">
              {m.items.map((item) => (
                <li key={item.command.id}>
                  <button
                    type="button"
                    className="menu-item"
                    disabled={item.command.enabled ? !item.command.enabled(ctx) : false}
                    onClick={() => {
                      setOpen(null);
                      void item.command.run(ctx);
                    }}
                  >
                    {item.label}
                    {item.shortcut && os && <kbd>{formatShortcut(item.shortcut, os)}</kbd>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}
