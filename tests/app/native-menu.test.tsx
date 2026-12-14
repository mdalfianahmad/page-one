// @vitest-environment jsdom
// US-099: on macOS the menus go in the system menu bar (fake menu driver here; the Tauri driver has its own test).
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { buildMenus, toAccelerator } from '../../src/app/menus';
import { nativeMenus } from '../../src/app/nativeMenu';
import { commands } from '../../src/app/registries';
import type { CommandDef } from '../../src/app/types';
import { createFakePlatform } from '../../src/platform/fake';
import { launch, logText, settle } from '../features/files/support';
import { testContext } from '../support/context';

afterEach(cleanup);

const inWindowMenus = () => screen.queryByRole('navigation', { name: 'Menus' });

test('US-099-AC1: on macOS the system menu bar gets File, Edit, View, Help from the registry, with shortcuts, and the in-window menu is hidden', async () => {
  const platform = createFakePlatform();
  platform.menu.systemBar = true;
  await launch({ platform });
  await settle();
  const want = buildMenus(commands());
  const got = platform.menu.installed!;
  expect(got.map((m) => m.label)).toEqual(['File', 'Edit', 'View', 'Help']);
  expect(got.map((m) => m.items.map((i) => [i.label, i.accelerator ?? null]))).toEqual(
    want.map((m) => m.items.map((i) => [i.label, (i.shortcut ? toAccelerator(i.shortcut) : undefined) ?? null])),
  );
  expect(got.find((m) => m.label === 'File')!.items.find((i) => i.label === 'Save now')!.accelerator).toBe('CmdOrCtrl+S');
  expect(inWindowMenus()).toBeNull();
});

test('US-099-AC1: where there is no system menu bar (Windows) the in-window menu stays', async () => {
  const platform = createFakePlatform();
  platform.menu.systemBar = false;
  await launch({ platform });
  await settle();
  expect(inWindowMenus()).not.toBeNull();
});

test('US-099-AC1: shortcuts become accelerators, Mod as CmdOrCtrl; a two-step shortcut has none', () => {
  expect(toAccelerator('Mod+S')).toBe('CmdOrCtrl+S');
  expect(toAccelerator('Mod+Shift+G')).toBe('CmdOrCtrl+Shift+G');
  expect(toAccelerator('Escape Tab')).toBeUndefined();
});

test('US-099-AC2: an item runs its command; an unavailable command does nothing', async () => {
  const ctx = testContext();
  const ran = vi.fn();
  const blocked = vi.fn();
  let open = false;
  const cmds: CommandDef[] = [
    { id: 't.go', label: 'Go', menu: 'file', run: ran },
    { id: 't.no', label: 'No', menu: 'file', enabled: () => open, run: blocked },
  ];
  const [file] = nativeMenus(buildMenus(cmds), ctx);
  file!.items[0]!.run();
  file!.items[1]!.run();
  expect(ran).toHaveBeenCalledWith(ctx);
  expect(blocked).not.toHaveBeenCalled();
  open = true;
  file!.items[1]!.run();
  expect(blocked).toHaveBeenCalledOnce();
});

test('US-099-AC3: Undo and Redo act on a focused text field when the script editor is not where focus is', async () => {
  const ctx = testContext();
  const undo = commands().find((c) => c.id === 'edit.undo')!;
  const redo = commands().find((c) => c.id === 'edit.redo')!;
  const bold = commands().find((c) => c.id === 'edit.bold')!;
  expect(undo.enabled!(ctx)).toBe(false); // no editor, no field
  const field = document.createElement('input');
  const box = document.createElement('input');
  box.type = 'checkbox';
  document.body.append(field, box);
  const exec = vi.fn(() => true);
  const doc = document as unknown as { execCommand: typeof exec };
  const original = doc.execCommand;
  doc.execCommand = exec;
  try {
    box.focus();
    expect(undo.enabled!(ctx)).toBe(false); // a checkbox is not a text field
    field.focus();
    expect(undo.enabled!(ctx)).toBe(true);
    expect(bold.enabled!(ctx)).toBe(false); // ⌘B in a field never touches the script
    await undo.run(ctx);
    await redo.run(ctx);
    expect(exec.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['undo', 'redo']);
  } finally {
    doc.execCommand = original;
    field.remove();
    box.remove();
  }
});

test('US-099-AC5: if the system menu cannot be set up, the in-window menu is shown and the failure is logged', async () => {
  const platform = createFakePlatform();
  platform.menu.systemBar = true;
  platform.menu.failWith = new Error('menu refused');
  await launch({ platform });
  await settle();
  await act(async () => {});
  expect(inWindowMenus()).not.toBeNull();
  const log = await logText(platform);
  expect(log).toMatch(/menu bar: menu refused/);
});
