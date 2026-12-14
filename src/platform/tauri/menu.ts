// The system menu bar on macOS (US-099). File, Edit, View, and Help come from the commands registry; the
// Mac's own items (About, Hide, Cut/Copy/Paste, Minimize…) are Tauri's predefined items, which reach the
// webview through the system. Windows keeps the in-window menu, so nothing is set there.
import { Menu } from '@tauri-apps/api/menu';
import type { MenuDriver, NativeMenu, OsName } from '../types';

export function createMenu(os: () => Promise<OsName>, closeWindow: () => Promise<void>): MenuDriver {
  return {
    async installAppMenu(menus: NativeMenu[]) {
      if ((await os()) !== 'macos') return false;
      const sep = { item: 'Separator' as const };
      const submenu = (m: NativeMenu) => ({
        text: m.label,
        items: [
          ...m.items.map((i) => ({ id: i.id, text: i.label, ...(i.accelerator ? { accelerator: i.accelerator } : {}), action: () => i.run() })),
          // Cut, Copy, Paste, and Select All are the system's: they work in the script and in every text field.
          ...(m.label === 'Edit' ? [sep, { item: 'Cut' as const }, { item: 'Copy' as const }, { item: 'Paste' as const }, { item: 'SelectAll' as const }] : []),
        ],
      });
      const app = {
        text: 'Page One',
        items: [
          { item: { About: null } },
          sep,
          { item: 'Hide' as const },
          { item: 'HideOthers' as const },
          { item: 'ShowAll' as const },
          sep,
          // Not the predefined Quit, which ends the app without the window's close path: this one runs the
          // before-quit tasks (the script is saved), like the close button (US-099-AC4).
          { id: 'app.quit', text: 'Quit Page One', accelerator: 'CmdOrCtrl+Q', action: () => void closeWindow() },
        ],
      };
      const windowMenu = {
        text: 'Window',
        items: [
          { item: 'Minimize' as const },
          { item: 'Zoom' as const },
          { item: 'Fullscreen' as const },
          sep,
          // Closing the only window quits, so ⌘W takes the same saving path as Quit.
          { id: 'window.close', text: 'Close Window', accelerator: 'CmdOrCtrl+W', action: () => void closeWindow() },
        ],
      };
      const help = menus.filter((m) => m.label === 'Help');
      const rest = menus.filter((m) => m.label !== 'Help');
      const menu = await Menu.new({ items: [app, ...rest.map(submenu), windowMenu, ...help.map(submenu)] });
      await menu.setAsAppMenu();
      return true;
    },
  };
}
