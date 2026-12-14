// US-099: the Tauri menu driver. Node stands in for the webview; the real menu bar is checked on a Mac (MANUAL.md).
import { beforeEach, expect, test, vi } from 'vitest';

let os = 'macos';
const created: unknown[] = [];
const setAsAppMenu = vi.fn(async () => null);
const close = vi.fn(async () => {});

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string) => (cmd === 'app_build_info' ? { os, fallback: false } : null)),
  Channel: class {},
}));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ close }) }));
vi.mock('@tauri-apps/api/menu', () => ({
  Menu: {
    new: vi.fn(async (opts: unknown) => {
      created.push(opts);
      return { setAsAppMenu };
    }),
  },
}));

import { createTauriPlatform } from '../../../src/platform/tauri';

type Opts = { text?: string; item?: unknown; accelerator?: string; action?: () => void; items?: Opts[] };

beforeEach(() => {
  created.length = 0;
  setAsAppMenu.mockClear();
  close.mockClear();
});

const file = vi.fn();
const menus = [
  { label: 'File', items: [{ id: 'file.save', label: 'Save now', accelerator: 'CmdOrCtrl+S', run: file }] },
  { label: 'Edit', items: [{ id: 'edit.undo', label: 'Undo', accelerator: 'CmdOrCtrl+Z', run: () => {} }] },
  { label: 'Help', items: [{ id: 'help.keys', label: 'Keyboard shortcuts', run: () => {} }] },
];

test('US-099-AC1, AC3, AC4: on macOS the app menu, the given menus, Mac edit items, and Window are set as the app menu', async () => {
  os = 'macos';
  const ok = await createTauriPlatform().menu.installAppMenu(menus);
  expect(ok).toBe(true);
  expect(setAsAppMenu).toHaveBeenCalledOnce();
  const top = (created[0] as Opts).items!;
  expect(top.map((m) => m.text)).toEqual(['Page One', 'File', 'Edit', 'Window', 'Help']);
  const app = top[0]!.items!;
  expect(app.map((i) => i.item ?? i.text)).toEqual([{ About: null }, 'Separator', 'Hide', 'HideOthers', 'ShowAll', 'Separator', 'Quit Page One']);
  const quit = app[6]!;
  expect(quit.accelerator).toBe('CmdOrCtrl+Q');
  quit.action!();
  expect(close).toHaveBeenCalledOnce(); // the close button's path: the script is saved first
  const fileMenu = top[1]!.items!;
  expect(fileMenu[0]).toMatchObject({ text: 'Save now', accelerator: 'CmdOrCtrl+S' });
  fileMenu[0]!.action!();
  expect(file).toHaveBeenCalledOnce();
  expect(top[2]!.items!.map((i) => i.item ?? i.text)).toEqual(['Undo', 'Separator', 'Cut', 'Copy', 'Paste', 'SelectAll']);
  expect(top[3]!.items!.map((i) => i.item ?? i.text)).toEqual(['Minimize', 'Zoom', 'Fullscreen', 'Separator', 'Close Window']);
  const closeItem = top[3]!.items![4]!;
  expect(closeItem.accelerator).toBe('CmdOrCtrl+W');
  closeItem.action!();
  expect(close).toHaveBeenCalledTimes(2);
});

test('US-099-AC1: on Windows no system menu is set and the window keeps its own', async () => {
  os = 'windows';
  expect(await createTauriPlatform().menu.installAppMenu(menus)).toBe(false);
  expect(created).toHaveLength(0);
});
