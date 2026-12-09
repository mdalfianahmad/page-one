import { useState } from 'react';
import type { Menu } from './menus';
import type { AppContext } from './types';

/** In-window menus built from the command registry. Plain popovers, never modal. */
export function MenuBar({ menus, ctx }: { menus: Menu[]; ctx: AppContext }) {
  const [open, setOpen] = useState<string | null>(null);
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
                    {item.shortcut && <kbd>{item.shortcut}</kbd>}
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
