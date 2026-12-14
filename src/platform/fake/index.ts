import type { Platform } from '../types';
import { createLog } from '../log';
import { createFakeAssistant, type FakeAssistant } from './assistant';
import { createFakeClock, type FakeClock } from './clock';
import { createFakeFs, type FakeFs } from './fs';
import {
  createFakeDialog,
  createFakeMenu,
  createFakeShell,
  createFakeUpdater,
  createFakeWindow,
  type FakeDialog,
  type FakeMenu,
  type FakeShell,
  type FakeUpdater,
  type FakeWindow,
} from './drivers';

export * from './clock';
export * from './fs';
export * from './drivers';
export * from './assistant';

export interface FakePlatform extends Platform {
  kind: 'fake';
  fs: FakeFs;
  dialog: FakeDialog;
  window: FakeWindow;
  updater: FakeUpdater;
  shell: FakeShell;
  clock: FakeClock;
  assistant: FakeAssistant;
  menu: FakeMenu;
}

/** Every driver in memory. Unit and browser tests use this; the in-app self-test uses the real drivers. */
export function createFakePlatform(opts: { wall?: number } = {}): FakePlatform {
  const fs = createFakeFs();
  const clock = createFakeClock({ wall: opts.wall ?? 0 });
  const dialog = createFakeDialog();
  // A dialog grants the chosen path, as the native module does.
  dialog.onGrant = (p) => fs.putScript(p, fs.textOf(p) ?? '');
  return {
    kind: 'fake',
    fs,
    clock,
    dialog,
    window: createFakeWindow(),
    updater: createFakeUpdater(),
    shell: createFakeShell(),
    log: createLog({ fs, clock }),
    assistant: createFakeAssistant(),
    menu: createFakeMenu(),
  };
}
