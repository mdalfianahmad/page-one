// The real platform drivers (PRD: Platform drivers; CONTRACTS.md section 4). The only folder that
// imports @tauri-apps/*. File access goes through the native `fileio_*` and `appdata_*` commands;
// the webview itself has no file-system permission.
import { Channel } from '@tauri-apps/api/core';
import { LogicalPosition, LogicalSize } from '@tauri-apps/api/dpi';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { createLog } from '../log';
import {
  type AppDataArea,
  type ClockDriver,
  type DialogDriver,
  type FileEvent,
  type FileStat,
  type FsDriver,
  type LaunchArgs,
  type OsName,
  type Platform,
  type SelfTestResult,
  type ShellDriver,
  type SnapshotEntry,
  type WindowBounds,
  type WindowDriver,
} from '../types';
import { createAssistant } from './assistant';
import { createMenu } from './menu';
import { call, syncUnlisten } from './invoke';
import { createUpdater } from './updater';

export interface TauriPlatform extends Platform {
  kind: 'tauri';
}

function createClock(): ClockDriver {
  return {
    wallNow: () => Date.now(),
    setTimer: (ms, fn) => globalThis.setTimeout(fn, ms) as unknown as number,
    clearTimer: (handle) => globalThis.clearTimeout(handle),
  };
}

function createFs(): FsDriver {
  const area = (a: AppDataArea, rest: Record<string, unknown>) => ({ area: a, ...rest });
  return {
    read: async (path) => new Uint8Array(await call<ArrayBuffer>('fileio_read', { path })),
    stat: (path) => call<FileStat | null>('fileio_stat', { path }),
    writeAtomic: (path, text) => call<void>('fileio_write_atomic', { path, text }),
    async watch(path, onEvent) {
      const channel = new Channel<FileEvent>();
      channel.onmessage = onEvent;
      const { watchId } = await call<{ watchId: number }>('fileio_watch', { path, onEvent: channel });
      return () => void call<void>('fileio_unwatch', { watchId }).catch(() => undefined);
    },
    grantRecent: (path) => call<void>('fileio_grant_recent', { path }),
    recentList: () => call<string[]>('fileio_recent_list'),
    recentRemove: (path) => call<void>('fileio_recent_remove', { path }),
    listSiblings: (scriptPath) => call<string[]>('fileio_list_siblings', { scriptPath }),
    writeSibling: (scriptPath, name, text) => call<string>('fileio_write_sibling', { scriptPath, name, text }),
    snapshots: {
      list: (scriptPath) => call<SnapshotEntry[]>('fileio_snapshot_list', { scriptPath }),
      write: (scriptPath, seq, text) => call<SnapshotEntry>('fileio_snapshot_write', { scriptPath, seq, text }),
      remove: (scriptPath, seq) => call<void>('fileio_snapshot_remove', { scriptPath, seq }),
    },
    appData: {
      read: (a, name) => call<string | null>('appdata_read', area(a, { name })),
      write: (a, name, text) => call<void>('appdata_write', area(a, { name, text })),
      append: (a, name, text) => call<void>('appdata_append', area(a, { name, text })),
      size: (a, name) => call<number>('appdata_size', area(a, { name })),
      rename: (a, from, to) => call<void>('appdata_rename', area(a, { from, to })),
      remove: (a, name) => call<void>('appdata_remove', area(a, { name })),
    },
  };
}

function createDialog(): DialogDriver {
  return {
    openScript: () => call<string | null>('dialog_open_script'),
    saveScript: (suggestedName) => call<string | null>('dialog_save_script', { suggestedName }),
    exportFile: (scriptPath, ext) => call<string | null>('dialog_export', { scriptPath, ext }),
  };
}

/** Bounds are logical pixels (independent of the display's scale factor). */
function createWindow(): WindowDriver {
  const win = () => getCurrentWindow();
  let os: Promise<OsName> | null = null;
  return {
    isFullscreen: () => win().isFullscreen(),
    setFullscreen: (on) => win().setFullscreen(on),
    async getBounds(): Promise<WindowBounds> {
      const w = win();
      const scale = await w.scaleFactor();
      const size = (await w.outerSize()).toLogical(scale);
      const pos = (await w.outerPosition()).toLogical(scale);
      return { width: size.width, height: size.height, x: pos.x, y: pos.y };
    },
    async setBounds(b) {
      const w = win();
      await w.setSize(new LogicalSize(b.width, b.height));
      await w.setPosition(new LogicalPosition(b.x, b.y));
    },
    onFocusChange: (cb) => syncUnlisten(win().onFocusChanged(({ payload }) => cb(payload))),
    onFileDrop: (cb) => syncUnlisten(listen<{ path: string }>('app://file-drop', (e) => cb(e.payload.path))),
    onCloseRequested: (cb) =>
      syncUnlisten(
        win().onCloseRequested((e) => {
          // The app runs its before-quit tasks, then calls close().
          e.preventDefault();
          cb();
        }),
      ),
    close: () => win().destroy(),
    launchArgs: () => call<LaunchArgs>('app_launch_args'),
    finishSelfTest: (results: SelfTestResult[]) => call<void>('selftest_finish', { results }),
    os: () => (os ??= call<{ os: OsName }>('app_build_info').then((info) => info.os)),
  };
}

function createShell(): ShellDriver {
  return {
    openFolder: (target) => call<void>('shell_open_folder', { target }),
    openReleasePage: (version) => call<void>('shell_open_release_page', { version }),
    relaunch: (args) => call<void>('app_relaunch', { args }),
    exit: (code) => call<void>('app_exit', { code }),
  };
}

/** `fallback` comes from the native `app_build_info` (US-009); `startTauri` reads it before creating the platform. */
export function createTauriPlatform(opts: { fallback?: boolean } = {}): TauriPlatform {
  const fs = createFs();
  const clock = createClock();
  const window = createWindow();
  const log = createLog({ fs, clock });
  return {
    kind: 'tauri',
    fs,
    clock,
    dialog: createDialog(),
    window,
    menu: createMenu(window.os, () =>
      getCurrentWindow()
        .close()
        .catch((e: unknown) => log.event({ type: 'error', area: 'app', error: `quit: ${e instanceof Error ? e.message : String(e)}` })),
    ),
    updater: createUpdater(opts.fallback ?? false),
    shell: createShell(),
    log,
    assistant: createAssistant(),
  };
}
