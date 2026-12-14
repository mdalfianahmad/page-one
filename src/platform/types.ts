// Platform driver interfaces (PRD: Shared contracts; CONTRACTS.md).
// Real drivers: src/platform/tauri (S1). Fakes: src/platform/fake.

// ---- Errors -----------------------------------------------------------------------
export type DriverErrorKind =
  | 'not_granted' // path outside the allowed locations (US-079)
  | 'not_found'
  | 'permission' // read-only file or folder, access denied
  | 'disk_full'
  | 'busy' // another program holds the file (after retries)
  | 'invalid_name' // sibling or app-data name not allowed
  | 'network'
  | 'malformed' // update manifest could not be parsed
  | 'signature' // update signature did not verify
  | 'cancelled'
  | 'not_implemented'
  | 'io';

/** Every driver rejects with this. Matches the native command error shape `{kind, message, path?}`. */
export class DriverError extends Error {
  readonly kind: DriverErrorKind;
  readonly path?: string;
  constructor(kind: DriverErrorKind, message: string, path?: string) {
    super(message);
    this.name = 'DriverError';
    this.kind = kind;
    if (path !== undefined) this.path = path;
  }
}

// ---- clock ------------------------------------------------------------------------
export type TimerHandle = number;

export interface ClockDriver {
  /** Wall-clock time in milliseconds since the Unix epoch. May move backwards. */
  wallNow(): number;
  /** Timer clock: run `fn` once after `ms`. */
  setTimer(ms: number, fn: () => void): TimerHandle;
  clearTimer(handle: TimerHandle): void;
}

// ---- fs ---------------------------------------------------------------------------
export interface FileStat {
  size: number;
  mtimeMs: number;
  readonly: boolean;
}

export type FileEventKind = 'modify' | 'create' | 'remove' | 'rename';
export interface FileEvent {
  path: string;
  kind: FileEventKind;
}

export type AppDataArea = 'settings' | 'log';

export interface SnapshotEntry {
  /** File name inside the script's snapshot folder: `<script name>.<seq, 6 digits>.fountain`. */
  name: string;
  seq: number;
}

export interface FsDriver {
  /** Raw bytes of a granted script or allowed sibling. */
  read(path: string): Promise<Uint8Array>;
  /** null when the file does not exist. */
  stat(path: string): Promise<FileStat | null>;
  /** Temporary file in the same folder, then one-step replace (US-071). */
  writeAtomic(path: string, text: string): Promise<void>;
  /** Watches one granted script. Survives in-place writes, temp-and-rename, delete-and-recreate. */
  watch(path: string, onEvent: (event: FileEvent) => void): Promise<() => void>;
  /** Grants a path from the recent list kept natively; rejects `not_granted` otherwise. */
  grantRecent(path: string): Promise<void>;
  /** The recent list, newest first. Every path granted by dialog, drop, or launch argument is added natively. */
  recentList(): Promise<string[]>;
  recentRemove(path: string): Promise<void>;
  /** Names (not paths) of `*.recovered-<n>.fountain` and `PAGE-ONE-FORMAT.md` beside the script. */
  listSiblings(scriptPath: string): Promise<string[]>;
  /** Writes an allowed sibling by name; returns its full path. */
  writeSibling(scriptPath: string, name: string, text: string): Promise<string>;
  snapshots: {
    list(scriptPath: string): Promise<SnapshotEntry[]>;
    write(scriptPath: string, seq: number, text: string): Promise<SnapshotEntry>;
    remove(scriptPath: string, seq: number): Promise<void>;
  };
  /** The app's own folders. `name` is a plain file name, no separators. */
  appData: {
    read(area: AppDataArea, name: string): Promise<string | null>;
    write(area: AppDataArea, name: string, text: string): Promise<void>;
    append(area: AppDataArea, name: string, text: string): Promise<void>;
    /** Byte size; 0 when missing. */
    size(area: AppDataArea, name: string): Promise<number>;
    /** Replaces `to` if it exists. No-op when `from` is missing. */
    rename(area: AppDataArea, from: string, to: string): Promise<void>;
    /** No-op when missing. */
    remove(area: AppDataArea, name: string): Promise<void>;
  };
}

// ---- dialog -----------------------------------------------------------------------
export interface DialogDriver {
  /** OS open dialog filtered to .fountain. The chosen path is granted natively. null when cancelled. */
  openScript(): Promise<string | null>;
  /** OS save dialog. The chosen path is granted natively. null when cancelled. */
  saveScript(suggestedName: string): Promise<string | null>;
  /**
   * OS save dialog for an export (US-080-AC1): opens in the script's folder with `<script stem>.<ext>`,
   * filtered to `ext`. The chosen path is granted natively for writing this run and is not added to the
   * recent scripts. null when cancelled.
   */
  exportFile(scriptPath: string, ext: ExportExt): Promise<string | null>;
}

export type ExportExt = 'pdf' | 'txt';
/** The operating system the app runs on, from the native `app_build_info` (`std::env::consts::OS`). */
export type OsName = 'macos' | 'windows' | 'linux';

// ---- window -----------------------------------------------------------------------
export interface WindowBounds {
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface LaunchArgs {
  /** A script path given on the command line or by the OS (granted natively). */
  scriptPath: string | null;
  /** Set by `--self-test <result path>`. */
  selfTest: { resultPath: string; forceFail: boolean } | null;
}

export interface SelfTestResult {
  name: string;
  pass: boolean;
  detail: string;
}

export interface WindowDriver {
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
  getBounds(): Promise<WindowBounds>;
  setBounds(bounds: WindowBounds): Promise<void>;
  /** Called with true on focus, false on blur. Returns unsubscribe. */
  onFocusChange(cb: (focused: boolean) => void): () => void;
  /** Called when a .fountain file is dropped on the window (path granted natively). */
  onFileDrop(cb: (path: string) => void): () => void;
  /** Called when the user asks to close the window; the app runs before-quit tasks, then calls `close`. */
  onCloseRequested(cb: () => void): () => void;
  close(): Promise<void>;
  launchArgs(): Promise<LaunchArgs>;
  /** Writes the self-test JSON to the result path and exits: 0 when every result passed. */
  finishSelfTest(results: SelfTestResult[]): Promise<void>;
  /** The operating system (the `os` field of the native `app_build_info`), e.g. for line endings (US-081-AC3). */
  os(): Promise<OsName>;
}

// ---- menu --------------------------------------------------------------------------
/** One command in a system menu (US-099). */
export interface NativeMenuItem {
  id: string;
  label: string;
  /** Tauri accelerator form, e.g. `CmdOrCtrl+Shift+G`. */
  accelerator?: string;
  run(): void;
}

export interface NativeMenu {
  label: string;
  items: NativeMenuItem[];
}

export interface MenuDriver {
  /**
   * Where the OS has a system menu bar (macOS), puts these menus there with the OS's own app, Edit, and
   * Window items around them, and resolves true. Resolves false where the window keeps its own menu
   * (Windows). Rejects if the system menu could not be set up.
   */
  installAppMenu(menus: NativeMenu[]): Promise<boolean>;
}

// ---- updater ----------------------------------------------------------------------
export interface UpdateOffer {
  version: string;
  notes: string;
}

export interface UpdaterDriver {
  /** True on a platform marked fallback in the build configuration (US-009): never downloads. */
  readonly fallback: boolean;
  currentVersion(): Promise<string>;
  /** null when the offered version is not newer. Rejects `network` or `malformed`. */
  check(): Promise<UpdateOffer | null>;
  /** Downloads and verifies; rejects `signature`, `network`, `cancelled`. A partial download is discarded. */
  download(offer: UpdateOffer, onProgress?: (received: number, total: number | null) => void): Promise<void>;
  /** Installs the downloaded update. Callers run before-quit tasks first. */
  install(): Promise<void>;
}

// ---- shell ------------------------------------------------------------------------
export type FolderTarget =
  | { area: 'log' }
  | { area: 'settings' }
  | { area: 'snapshots'; scriptPath: string }
  | { area: 'script'; scriptPath: string };

export interface ShellDriver {
  /** Opens the folder in the system file manager. The native side resolves the folder. */
  openFolder(target: FolderTarget): Promise<void>;
  /** Opens the release page for a version in the default browser. */
  openReleasePage(version: string): Promise<void>;
  /** Restarts the app with these arguments (e.g. the open script's path). */
  relaunch(args: string[]): Promise<void>;
  exit(code: number): Promise<void>;
}

// ---- assistant (CONTRACTS.md 11.8) ----------------------------------------------
export type AssistantToolName =
  | 'get_script_summary'
  | 'read_scene'
  | 'read_script'
  | 'list_suggestions'
  | 'suggest_scene_body'
  | 'suggest_new_scene'
  | 'suggest_scene_summary'
  | 'suggest_beat'
  | 'suggest_scene_heading'
  | 'suggest_title_page'
  | 'save_script'
  | 'new_script';

export type AssistantErrorCode =
  | 'app_unavailable'
  | 'auth_failed'
  | 'busy'
  | 'in_use'
  | 'path_too_long'
  | 'protocol'
  | 'too_large'
  | 'invalid_input'
  | 'unknown_tool'
  | 'no_script'
  | 'read_only'
  | 'not_found'
  | 'stale_base'
  | 'limit_reached'
  | 'timeout'
  | 'disabled'
  | 'internal';

type AssistantJson = null | boolean | number | string | AssistantJson[] | { [key: string]: AssistantJson };

/** One validated `tools/call`, relayed by the native side (event `app://assistant-request`). */
export interface AssistantRequest {
  requestId: number;
  tool: AssistantToolName;
  args: { [key: string]: AssistantJson };
}

export type AssistantOutcome = { ok: AssistantJson } | { error: { code: AssistantErrorCode; message: string } };

export interface AssistantStatus {
  listening: boolean;
  clients: number;
  error: { code: AssistantErrorCode; message: string } | null;
}

export interface AssistantClientConfig {
  command: string;
  args: string[];
}

export interface AssistantDriver {
  /** `true` starts listening if not already; `false` stops. A start failure is in `status.error`, not a rejection. */
  setEnabled(on: boolean): Promise<AssistantStatus>;
  status(): Promise<AssistantStatus>;
  clientConfig(): Promise<AssistantClientConfig>;
  /** Each validated call from a connected assistant; answer it with `respond`. Returns unsubscribe. */
  onRequest(cb: (r: AssistantRequest) => void): () => void;
  respond(requestId: number, outcome: AssistantOutcome): Promise<void>;
  /** Start, stop, failure, and each change in the client count. Returns unsubscribe. */
  onStatus(cb: (s: AssistantStatus) => void): () => void;
}

// ---- log --------------------------------------------------------------------------
// The log interface accepts paths, counts, versions, and error text only. No field can carry script content.
export type LogEvent =
  | { type: 'save_failed'; path: string; error: string }
  | { type: 'outside_change_applied'; path: string }
  | { type: 'merge_conflict'; path: string; count: number }
  | { type: 'update_check'; result: 'latest' | 'available' | 'failed'; version: string | null; error: string | null }
  | { type: 'update_install'; result: 'installed' | 'failed'; version: string; error: string | null }
  | { type: 'settings_reset'; path: string; error: string }
  | { type: 'script_opened'; path: string; count: number }
  | { type: 'error'; area: LogArea; error: string }
  // AI assistants (CONTRACTS.md 11.8): tool names, kinds, result codes, and native error text only.
  | { type: 'assistant_access'; result: 'started' | 'stopped' | 'failed'; error: string | null }
  | { type: 'assistant_call'; tool: string; result: 'ok' | AssistantErrorCode }
  | { type: 'suggestion'; action: 'created' | 'accepted' | 'rejected' | 'stale' | 'applied'; kind: 'scene_body' | 'new_scene' | 'scene_summary' | 'beat' | 'scene_heading' | 'title_page' };

/** Fixed areas for general failures; a closed set so no free text can pass through it. */
export type LogArea = 'fs' | 'update' | 'settings' | 'selftest' | 'snapshot' | 'watch' | 'app' | 'assistant';

export interface LogDriver {
  /** Appends one timestamped line. Never throws. */
  event(event: LogEvent): Promise<void>;
}

// ---- all drivers ------------------------------------------------------------------
export interface Platform {
  kind: 'tauri' | 'fake';
  fs: FsDriver;
  dialog: DialogDriver;
  window: WindowDriver;
  updater: UpdaterDriver;
  shell: ShellDriver;
  log: LogDriver;
  clock: ClockDriver;
  assistant: AssistantDriver;
  menu: MenuDriver;
}
