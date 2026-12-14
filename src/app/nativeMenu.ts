// The menus in the system menu bar (US-099): the in-window menus' commands, handed to the menu driver,
// and whether the system bar took them (then the in-window menu is hidden).
import type { NativeMenu } from '../platform/types';
import { toAccelerator, type Menu } from './menus';
import type { AppContext } from './types';

/** The in-window menus as system menus. A command unavailable when chosen does nothing (US-099-AC2). */
export function nativeMenus(menus: Menu[], ctx: AppContext): NativeMenu[] {
  return menus.map((m) => ({
    label: m.label,
    items: m.items.map((i) => {
      const accelerator = i.shortcut ? toAccelerator(i.shortcut) : undefined;
      return {
        id: i.command.id,
        label: i.label,
        ...(accelerator ? { accelerator } : {}),
        run: () => {
          if (i.command.enabled && !i.command.enabled(ctx)) return;
          void i.command.run(ctx);
        },
      };
    }),
  }));
}

export interface SystemMenuState {
  get(): boolean;
  set(onSystemBar: boolean): void;
  subscribe(listener: () => void): () => void;
}

const all = new WeakMap<AppContext, SystemMenuState>();

/** Whether the menus are in the system menu bar for this app. False until the driver says so. */
export function systemMenuFor(ctx: AppContext): SystemMenuState {
  let s = all.get(ctx);
  if (!s) {
    let value = false;
    const listeners = new Set<() => void>();
    s = {
      get: () => value,
      set(next) {
        value = next;
        for (const l of [...listeners]) l();
      },
      subscribe(l) {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
    all.set(ctx, s);
  }
  return s;
}
