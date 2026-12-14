# Contracts

Exact signatures every session builds against. Written by S0 from `PRD.md` → Shared contracts. The TypeScript source named in each section is the authority; this file mirrors it. A session that needs a change returns BLOCKED; it does not edit this file unless its brief lists it.

Conventions: all paths are absolute OS paths as strings. All times are milliseconds. "Rejects" means the promise rejects with a `DriverError` (`src/platform/types.ts`).

## 1. Document model — `src/core/model`

```ts
type ElementType = 'scene_heading' | 'action' | 'character' | 'dialog' | 'parenthetical' | 'transition' | 'shot' | 'text';
interface Span { text: string; bold?: boolean; italic?: boolean; underline?: boolean }
interface Source { text: string }               // exact source bytes incl. trailing blank lines; removed on edit
type BlockId = string;                          // unique within a session, never written to the file

interface ActBlock     { kind: 'act';     id: BlockId; title: string; src?: Source }
interface BeatBlock    { kind: 'beat';    id: BlockId; title: string; description: string; done: boolean; src?: Source }
interface ElementBlock { kind: 'element'; id: BlockId; type: ElementType; spans: Span[];
                         summary?: string; storyline?: string; fixed?: true;   // only when type === 'scene_heading'
                         src?: Source }
interface RawBlock     { kind: 'raw';     id: BlockId; text: string; reason: string; src?: Source }
type Block = ActBlock | BeatBlock | ElementBlock | RawBlock;

interface TitleField { key: string; value: string }   // value may contain '\n' (multi-line Contact)
interface Diagnostic { line: number; reason: string } // line is 1-based
type Paper = 'letter' | 'a4';
type Eol = '\n' | '\r\n';
interface Doc { titlePage: TitleField[]; blocks: Block[]; paper: Paper | null; scratchpad: string; eol: Eol; diagnostics: Diagnostic[] }

const ELEMENT_TYPES: readonly ElementType[];          // in the order above
function newId(): BlockId;                            // 'b1', 'b2', ...
```

Builders (`src/core/model/builders.ts`), for tests and new content. `SpanInput = string | Span | Span[]`; `''` gives `[]`.

```ts
function doc(...blocks: Block[]): Doc;
function doc(options: { titlePage?: TitleField[]; paper?: Paper | null; scratchpad?: string; eol?: Eol }, ...blocks: Block[]): Doc;
function element(type: ElementType, text: SpanInput): ElementBlock;
function heading(text: SpanInput, extra?: { summary?: string; storyline?: string; fixed?: boolean }): ElementBlock;
function action(text: SpanInput): ElementBlock;
function character(text: SpanInput): ElementBlock;
function dialog(text: SpanInput): ElementBlock;
function parenthetical(text: SpanInput): ElementBlock;  // text includes the round brackets
function transition(text: SpanInput): ElementBlock;
function shot(text: SpanInput): ElementBlock;
function textElement(text: SpanInput): ElementBlock;   // type 'text'
function speech(name: string, ...lines: string[]): ElementBlock[]; // '(…)' lines become parentheticals
function beat(title: string, extra?: { description?: string; done?: boolean }): BeatBlock;
function act(title: string): ActBlock;
function raw(text: string, reason: string): RawBlock;
function plainText(block: ElementBlock): string;       // spans joined, no markers
```
Builders never set `src` and leave `diagnostics` empty.

## 2. Module interfaces — types in `src/core/model/interfaces.ts`

### Fountain — `src/core/fountain/index.ts` (W-A)
```ts
interface EncodingError { kind: 'encoding_error'; offset: number; message: string } // offset: first invalid byte
export function read(input: string | Uint8Array): Doc | EncodingError;  // never throws
export function write(doc: Doc): string;
function isEncodingError(v: Doc | EncodingError): v is EncodingError;   // exported from src/core/model
```
- `Uint8Array` input is decoded as strict UTF-8; invalid bytes give `EncodingError`. A string input never gives one.
- `read` sets `src` on every block. `write` emits an unedited block's `src.text` unchanged, so `write(read(x)) === x` for valid input.
- `eol` is the first line ending found, `'\n'` when none. `write` uses `doc.eol` for canonical blocks.

### Layout — `src/core/layout/index.ts` (W-B)
```ts
type LineKind = ElementType | 'blank' | 'more' | 'contd';
interface LayoutLine { blockId: BlockId | null; kind: LineKind; col: number; text: string; spans: Span[] }
interface LayoutPage { number: number; lines: LayoutLine[] }   // body lines only; page number is not a line
interface LayoutResult { pages: LayoutPage[] }
export function layout(doc: Doc, options: { paper: Paper }): LayoutResult;
```
- `col` is the left margin in characters from the page edge (table in PRD → Page layout); a transition's `col` is its right-aligned start.
- `blank` lines have `blockId: null`, `col: 0`, `text: ''`, `spans: []`. `more`/`contd` lines carry the dialog's character block id.
- Golden hash: SHA-256 hex of `JSON.stringify(pages)` with `blockId` removed from every line.
- `act` and `beat` blocks produce no lines. A `raw` block is laid out as `action` lines of its text (unsupported content is shown as plain lines).

### Merge and sync — `src/core/sync/index.ts` (W-C)
```ts
interface MergeConflict { ours: string }                  // our losing paragraph, exact text
interface MergeResult { text: string; conflicts: MergeConflict[] }
export function merge3(base: string, ours: string, theirs: string): MergeResult;
```
W-C also exports from `src/core/sync`, driven only through the `ClockDriver` and callbacks:
```ts
export function createSaveScheduler(deps: { clock: ClockDriver; save: () => Promise<void> }): {
  changed(): void;          // a document change
  flush(): Promise<void>;   // save now if anything is pending (Ctrl/Cmd+S, before-quit); resolves after it lands
  dispose(): void;
};
export function createChangeDetector(deps: {
  clock: ClockDriver; read: () => Promise<string>; lastWrittenHash: () => string | null;
  hash: (text: string) => Promise<string>; apply: (text: string) => void;
}): { fileEvent(): void; dispose(): void };
export function snapshotDue(lastSnapshotWall: number | null, nowWall: number): boolean;
export function snapshotsToPrune(seqs: number[]): number[];                // all but the 30 highest
export function recoveryFileName(scriptFileName: string, existing: string[]): string; // '<name>.recovered-<n>.fountain'
export function sha256Hex(text: string): Promise<string>;                  // UTF-8 bytes, lower-case hex
```

### Derive — `src/core/derive/index.ts`
```ts
type BeatStatus = 'no_scenes' | 'in_progress' | 'done';
interface SceneInfo { number: number; id: BlockId; heading: string; beatId: BlockId | null; blockIds: BlockId[];
                      eighths: number; page: number; summary: string; storyline: string | null; fixed: boolean }
interface BeatInfo  { id: BlockId; number: number; title: string; description: string; status: BeatStatus;
                      sceneIds: BlockId[]; eighths: number }
export function scenes(doc: Doc, layout: LayoutResult): SceneInfo[];
export function beats(doc: Doc, layout: LayoutResult): BeatInfo[];
export function emptyBeatCount(doc: Doc): { empty: number; total: number; label: string }; // label: '<n> of <m> beats have no scenes yet'
export function wordCount(doc: Doc): number;
export function formatEighths(eighths: number): string;  // '1 4/8', '6/8'
```

## 3. Timing and constants — `src/core/constants.ts`
`SAVE_DEBOUNCE_MS 1000`, `SAVE_MAX_WAIT_MS 5000`, `SAVE_RETRY_MS 10000`, `OUTSIDE_CHANGE_SETTLE_MS 150`, `STABLE_REREAD_MS 50`, `SNAPSHOT_INTERVAL_MS 600000`, `SNAPSHOTS_KEPT 30`, `UPDATE_INTERVAL_MS 86400000`, `UPDATE_REEVALUATE_MS 3600000`, `FOCUS_BAR_HIDE_MS 2000`, `LOG_FILE_NAME 'app.log'`, `LOG_ROTATE_BYTES 1048576`, `LOG_FILES_KEPT 3`, `SETTINGS_FILE_NAME 'settings.json'`, `MAX_VISIBLE_NOTICES 3`, `LINES_PER_PAGE { letter: 52, a4: 56 }`.

## 4. Platform drivers — `src/platform/types.ts`

Feature code imports from `src/platform` only. Real drivers: `src/platform/tauri/` (S1), the only folder that imports `@tauri-apps/*` (lint rule `no-restricted-imports`). Fakes: `src/platform/fake/` (`createFakePlatform()`), used by unit and browser tests.

```ts
type DriverErrorKind = 'not_granted' | 'not_found' | 'permission' | 'disk_full' | 'busy' | 'invalid_name'
  | 'network' | 'malformed' | 'signature' | 'cancelled' | 'not_implemented' | 'io';
class DriverError extends Error { readonly kind: DriverErrorKind; readonly path?: string; constructor(kind, message, path?) }

interface ClockDriver {
  wallNow(): number;                                    // wall clock, ms since epoch; may move backwards
  setTimer(ms: number, fn: () => void): TimerHandle;    // timer clock
  clearTimer(handle: TimerHandle): void;
}

interface FileStat { size: number; mtimeMs: number; readonly: boolean }
type FileEventKind = 'modify' | 'create' | 'remove' | 'rename';
interface FileEvent { path: string; kind: FileEventKind }
type AppDataArea = 'settings' | 'log';
interface SnapshotEntry { name: string; seq: number }   // name: '<script stem>.<seq as 6 digits>.fountain'

interface FsDriver {
  read(path: string): Promise<Uint8Array>;
  stat(path: string): Promise<FileStat | null>;
  writeAtomic(path: string, text: string): Promise<void>;
  watch(path: string, onEvent: (e: FileEvent) => void): Promise<() => void>;
  grantRecent(path: string): Promise<void>;
  recentList(): Promise<string[]>;                      // newest first
  recentRemove(path: string): Promise<void>;
  listSiblings(scriptPath: string): Promise<string[]>;  // names only
  writeSibling(scriptPath: string, name: string, text: string): Promise<string>; // returns full path
  snapshots: {
    list(scriptPath: string): Promise<SnapshotEntry[]>; // ascending seq
    write(scriptPath: string, seq: number, text: string): Promise<SnapshotEntry>;
    remove(scriptPath: string, seq: number): Promise<void>;
  };
  appData: {
    read(area: AppDataArea, name: string): Promise<string | null>;
    write(area: AppDataArea, name: string, text: string): Promise<void>;
    append(area: AppDataArea, name: string, text: string): Promise<void>;
    size(area: AppDataArea, name: string): Promise<number>;      // 0 when missing
    rename(area: AppDataArea, from: string, to: string): Promise<void>; // replaces `to`; no-op if `from` missing
    remove(area: AppDataArea, name: string): Promise<void>;       // no-op if missing
  };
}

interface DialogDriver {
  openScript(): Promise<string | null>;                 // granted natively; null = cancelled
  saveScript(suggestedName: string): Promise<string | null>;
  exportFile(scriptPath: string, ext: ExportExt): Promise<string | null>; // S12: opens in the script's folder with '<stem>.<ext>'; granted for writing, not added to recent; null = cancelled
}
type ExportExt = 'pdf' | 'txt';
type OsName = 'macos' | 'windows' | 'linux';           // S12: the `os` field of `app_build_info`

interface WindowBounds { width: number; height: number; x: number; y: number }
interface LaunchArgs { scriptPath: string | null; selfTest: { resultPath: string; forceFail: boolean } | null }
interface SelfTestResult { name: string; pass: boolean; detail: string }
interface WindowDriver {
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
  getBounds(): Promise<WindowBounds>;
  setBounds(bounds: WindowBounds): Promise<void>;
  onFocusChange(cb: (focused: boolean) => void): () => void;
  onFileDrop(cb: (path: string) => void): () => void;   // only .fountain paths, granted natively
  onCloseRequested(cb: () => void): () => void;          // the app runs before-quit tasks, then close()
  close(): Promise<void>;
  launchArgs(): Promise<LaunchArgs>;
  finishSelfTest(results: SelfTestResult[]): Promise<void>; // writes JSON, exits 0 only if all passed
  os(): Promise<OsName>;                                 // S12: from `app_build_info` (US-081-AC3)
}

interface UpdateOffer { version: string; notes: string }
interface UpdaterDriver {
  readonly fallback: boolean;                            // platform marked fallback in build config (US-009)
  currentVersion(): Promise<string>;
  check(): Promise<UpdateOffer | null>;                  // null: not newer. Rejects 'network' | 'malformed'
  download(offer: UpdateOffer, onProgress?: (received: number, total: number | null) => void): Promise<void>; // rejects 'signature' | 'network' | 'cancelled'
  install(): Promise<void>;                              // installs the verified download
}

type FolderTarget = { area: 'log' } | { area: 'settings' } | { area: 'snapshots'; scriptPath: string } | { area: 'script'; scriptPath: string };
interface ShellDriver {
  openFolder(target: FolderTarget): Promise<void>;       // the native side resolves the folder
  openReleasePage(version: string): Promise<void>;
  relaunch(args: string[]): Promise<void>;
  exit(code: number): Promise<void>;
}

interface LogDriver { event(e: LogEvent): Promise<void> }  // never throws; see section 6
interface Platform { kind: 'tauri' | 'fake'; fs; dialog; window; updater; shell; log; clock }   // M2 adds `assistant: AssistantDriver` (section 11.6)

US-099 adds `menu: MenuDriver` (owner decision 2026-12-14):
```ts
interface NativeMenuItem { id: string; label: string; accelerator?: string /* `CmdOrCtrl+Shift+G` */; run(): void }
interface NativeMenu { label: string; items: NativeMenuItem[] }
interface MenuDriver {
  /** macOS: sets the system menu bar (Page One, the given menus, Window; Help last) and resolves true. Elsewhere resolves false. Rejects on failure. */
  installAppMenu(menus: NativeMenu[]): Promise<boolean>;
}
```
```

Fakes add test controls: `FakeClock.advance(ms)`, `.setWall(ms)`, `.pendingTimers()`; `FakeFs.putScript(path, text)` (grants), `.outsideWrite(path, text)`, `.outsideRemove(path)`, `.textOf(path)`, `.failNext(op, kind, message?)`, `.appDataNames(area)`, `.recent`; `FakeDialog.answers`, `.exports` (S12: `{scriptPath, ext, defaultPath}` per export dialog); `FakeWindow.osName` (S12, default `'macos'`); `FakeWindow.focus(bool)`, `.drop(path)`, `.requestClose()`, `.args`, `.selfTestResults`, `.closed`; `FakeUpdater.offer`, `.downloadError`, `.version`, `.fallback`, `.requests`, `.downloaded`, `.installed`; `FakeShell.calls`.

### Lifecycle — `src/platform/lifecycle.ts`
```ts
interface Lifecycle {
  registerBeforeQuit(name: string, task: () => Promise<void>): () => void;
  runBeforeQuit(): Promise<{ name: string; error: string }[]>;   // runs all to completion; never throws
  registerAtQuit(name: string, step: () => Promise<void>): () => void; // runs only after every before-quit task finished
  runAtQuit(): Promise<{ name: string; error: string }[]>;       // steps one at a time, in registration order; never throws
  currentScriptPath(): string | null;
  setCurrentScriptPath(path: string | null): void;
}
function createLifecycle(): Lifecycle;
```

## 5. Native commands (Rust, S1 skeleton, W-D bodies)

Invoked only from `src/platform/tauri/`. Argument keys are camelCase in JS (Tauri maps them to snake_case Rust parameters). Every command rejects with the error shape:

```ts
{ kind: DriverErrorKind; message: string /* OS error text */; path?: string }
```
The Tauri drivers convert it to `DriverError`. Until W-D, every `fileio_*` and `appdata_*` body returns `{kind: 'not_implemented'}`.

**Path rules (US-079), enforced natively for every `fileio_*` command:** the path is canonicalised (symlinks resolved, `..` rejected before resolution). Allowed: a script path granted this run by `dialog_*`, a file drop, a launch argument, or `fileio_grant_recent`; in a granted script's folder, its temporary save file, `*.recovered-<n>.fountain`, and `PAGE-ONE-FORMAT.md`. `appdata_*` names are plain file names (no separators, not `.`/`..`) inside the app's settings or log folder. Anything else: `not_granted` or `invalid_name`, and nothing is read or written.

| Command | Arguments | Result |
|---|---|---|
| `fileio_read` | `{path}` | raw bytes (`ArrayBuffer`, via `tauri::ipc::Response`) |
| `fileio_stat` | `{path}` | `{size, mtimeMs, readonly} \| null` |
| `fileio_write_atomic` | `{path, text}` | `null`. Temp file `.<name>.page-one-tmp` in the same folder, flush, replace in one step; on Windows retry the replace 5 times 50 ms apart, then `busy` |
| `fileio_watch` | `{path, onEvent: Channel<FileEvent>}` | `{watchId: number}`. Follows the path across in-place write, temp-and-rename, delete-and-recreate. No debouncing |
| `fileio_unwatch` | `{watchId}` | `null` |
| `fileio_grant_recent` | `{path}` | `null`; `not_granted` if the path is not in the native recent list |
| `fileio_recent_list` | `{}` | `string[]`, newest first |
| `fileio_recent_remove` | `{path}` | `null` |
| `fileio_list_siblings` | `{scriptPath}` | `string[]` names of allowed siblings that exist |
| `fileio_write_sibling` | `{scriptPath, name, text}` | `string` full path; atomic as above; `invalid_name` unless `<stem>.recovered-<n>.fountain` or `PAGE-ONE-FORMAT.md` |
| `fileio_snapshot_list` | `{scriptPath}` | `SnapshotEntry[]` ascending `seq` |
| `fileio_snapshot_write` | `{scriptPath, seq, text}` | `SnapshotEntry` |
| `fileio_snapshot_remove` | `{scriptPath, seq}` | `null` |
| `appdata_read` | `{area, name}` | `string \| null` |
| `appdata_write` | `{area, name, text}` | `null` (atomic) |
| `appdata_append` | `{area, name, text}` | `null` |
| `appdata_size` | `{area, name}` | `number` |
| `appdata_rename` | `{area, from, to}` | `null` |
| `appdata_remove` | `{area, name}` | `null` |
| `dialog_open_script` | `{}` | `string \| null`; grants and adds to recent |
| `dialog_save_script` | `{suggestedName}` | `string \| null`; grants and adds to recent |
| `dialog_export` | `{scriptPath, ext}` | S12. `string \| null`. `scriptPath` must be granted; `ext` is `pdf` or `txt` (else `invalid_name`). Opens in the script's folder with `<stem>.<ext>`, filtered to `ext`; grants the chosen path for writing this run; the recent list is left as it was. The export grant (fileio `grant_export`) is write-only, for that one path, and only for a `.pdf` or `.txt` name (else `invalid_name`); it is never written to the recent list |
| `shell_open_folder` | `{target: FolderTarget}` | `null`; folder resolved natively; on Windows passed to `explorer.exe` as one double-quoted raw argument (commas and spaces safe) |
| `shell_open_release_page` | `{version}` | `null`; opens `https://github.com/mdalfianahmad/page-one/releases/tag/v<version>` only |
| `app_launch_args` | `{}` | `LaunchArgs`; a script argument is granted natively |
| `app_build_info` | `{}` | `{fallback: boolean, os: 'macos' \| 'windows' \| 'linux'}`; `fallback` from the build configuration, `os` is `std::env::consts::OS` (S12) |
| `app_relaunch` | `{args: string[]}` | does not return; `args` is `[]` or the one script granted this run (else `invalid_name` / `not_granted`, and no restart); the app restarts with exactly those arguments |
| `app_exit` | `{code}` | does not return |
| `selftest_finish` | `{results: SelfTestResult[]}` | does not return; writes `{results}` JSON to the `--self-test` path, exits 0 only if every result passed |

The `assistant_*` commands and `app://assistant-*` events are in section 11.7.

Events (Rust → webview): `app://file-drop` `{path}` (after granting; `.fountain` only); window focus, close-requested, full screen, size and position use `@tauri-apps/api/window` inside the driver. Snapshot folders live in the app's snapshots folder, one per script, named `<script file name>-<first 8 hex of SHA-256 of the full path>` (US-076-AC7). Version: `@tauri-apps/api/app` `getVersion()`. Updates: `@tauri-apps/plugin-updater` `check()` → `download()` → `install()`; relaunch with arguments via `app_relaunch`.

**As built in S1** (what the framework forced or the skeleton fixed):
- Crates: `src-tauri` is a Cargo workspace. `crates/fileio` (file operations, `FileError {kind, message, path?}`) and `crates/launch` (argument parsing, self-test result file) have no Tauri dependency; `cargo test -p fileio -p launch` runs anywhere. The Tauri commands in `src-tauri/src/commands.rs` only adapt them.
- Fix (native gaps): `app_relaunch` is implemented; no native command returns `not_implemented` any more. The testable bodies of `shell_*`, the export dialog's rules, and the relaunch arguments live in `crates/fileio` (`src/shell.rs`; tests `tests/shell.rs`, `tests/export.rs`, `tests/relaunch.rs`), so CI's `-p fileio` runs them.
- Still `not_implemented` after S1: every `fileio_*`, `appdata_*`, `dialog_*`, `shell_*`, and `app_relaunch`. Implemented: `app_launch_args`, `app_build_info`, `app_exit`, `selftest_finish`.
- Launch: `--self-test` with no path exits 2 before the window opens. A self-test with zero results fails. If the webview does not call `selftest_finish` within 180 s, the native side writes a failing `selftest-timeout` result and exits 1.
- `app_build_info.fallback` is `true` only when the app was compiled with the environment variable `PAGE_ONE_UPDATE_FALLBACK` set to `1`.
- Desktop entry: `tauri build` and `tauri dev` use `src-tauri/vite.config.ts`, which rewrites the single `boot()` call in `src/main.tsx` to `startTauri(boot)` (`src/platform/tauri/start.ts`). The build fails if `main.tsx` stops containing exactly one `boot()`.
- Window permissions granted to the webview: `core:default`, set full screen, set size, set position, close, destroy, and `updater:default`. No `fs`, `shell`, `opener`, or `http` permission.

## 6. Log — `src/platform/log.ts`

```ts
type LogArea = 'fs' | 'update' | 'settings' | 'selftest' | 'snapshot' | 'watch' | 'app';
type LogEvent =
  | { type: 'save_failed'; path: string; error: string }
  | { type: 'outside_change_applied'; path: string }
  | { type: 'merge_conflict'; path: string; count: number }
  | { type: 'update_check'; result: 'latest' | 'available' | 'failed'; version: string | null; error: string | null }
  | { type: 'update_install'; result: 'installed' | 'failed'; version: string; error: string | null }
  | { type: 'settings_reset'; path: string; error: string }
  | { type: 'script_opened'; path: string; count: number }   // count = file notes
  | { type: 'error'; area: LogArea; error: string };
  // M2 adds the three assistant events and LogArea 'assistant' (section 11.8)
function createLog(deps: { fs: FsDriver; clock: ClockDriver }): LogDriver;
function formatLogLine(wallMs: number, e: LogEvent): string;
```
Line: `<ISO time> <type> key=value ...\n`; strings quoted, newlines escaped. `app.log` in the log folder rotates when the next line would pass 1 MB: `app.log` → `app.log.1` → `app.log.2`, oldest dropped (3 files). Never pass script text, a summary, a beat title, or any document content into `error`.

## 7. Registries — shapes in `src/app/types.ts`, collected by `src/app/registries.ts`

A feature adds one file. Nothing lists features. Each file default-exports one definition (commands and settings may export an array).

| Folder | Default export | Collected by |
|---|---|---|
| `src/commands/*.ts` | `CommandDef` | `commands()` |
| `src/settings/*.ts` | `SettingDef` | `settings()` |
| `src/views/<id>/index.tsx` | `ViewDef` | `views()` (sorted by `order`) |
| `src/selftest/checks/*.ts` | `CheckDef` | `checks()` (adds `file`) |
| `src/startup/*.ts` | `StartupDef` | `startups()` |

```ts
interface AppContext { platform: Platform; notices: NoticeStore; settings: SettingsStore; lifecycle: Lifecycle }
type MenuId = 'file' | 'edit' | 'view' | 'help';
interface CommandDef { id: string; label: string; menu?: MenuId; order?: number; shortcut?: string; // 'Mod+Shift+K'
                       enabled?(ctx: AppContext): boolean; run(ctx: AppContext): void | Promise<void> }
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
interface SettingDef<T extends Json = Json> { key: string; label: string; default: T; validate(v: unknown): v is T; section?: string }
interface ViewDef { id: string; label: string; order: number; inSwitcher: boolean; Component: ComponentType<{ ctx: AppContext }> }
interface StartupDef { name: string; start(ctx: AppContext): void | (() => void) | Promise<void | (() => void)> } // a returned function stops it
interface SelfTestContext { platform: Platform; forceFail: boolean }
interface CheckDef { name: string; run(ctx: SelfTestContext): void | string | Promise<void | string> } // throw = fail; string = detail
function buildMenus(cmds: CommandDef[]): { id: MenuId; label: string; items: { label: string; shortcut?: string; command: CommandDef }[] }[];
function runChecks(list: CheckDef[], ctx: SelfTestContext): Promise<SelfTestResult[]>;   // src/selftest/runner.ts
```
Duplicate ids, keys, or names throw at startup.

**Startup and quit** (`src/app/startup.ts`). `boot()` loads settings, routes the window's close request to the quit sequence, then calls `runStartups(startups(), ctx)`: every `start` once, in file-name order; a failing start is logged (`error`, area `app`) and the rest still start. A feature that must act at launch, on wake, on a timer, or at quit adds one file in `src/startup/`; it never edits `boot()`.
```ts
function runStartups(list: StartupDef[], ctx: AppContext): Promise<() => void>; // the returned function stops all
function createQuit(ctx: AppContext): () => Promise<void>; // the only quit path
```
Quit sequence: `lifecycle.runBeforeQuit()` (the pending save is one), then `lifecycle.runAtQuit()` (an update install is one), then `platform.window.close()`. Failures are logged, never block the close. A second close request while quitting joins the running quit.

## 8. Settings — `src/app/settingsStore.ts`
```ts
interface SettingsStore {
  load(): Promise<void>;                               // once at launch
  get<T extends Json = Json>(key: string): T;          // stored value if valid, else the declared default
  set(key: string, value: Json): Promise<void>;        // throws on unknown key or invalid value; persists
  subscribe(listener: () => void): () => void;
}
function createSettingsStore(deps: { fs: FsDriver; log: LogDriver; notices: NoticeStore; defs: SettingDef[] }): SettingsStore;
```
File: `settings.json` in the settings folder, a JSON object keyed by setting key. Corrupt or unreadable: kept as `settings.json.bad`, defaults written, `settings_reset` logged, notice key `settings-reset`.

## 9. Notices — `src/ui/notices/store.ts`, `NoticeRegion.tsx`
```ts
interface NoticeInput { key?: string; text: string; tone?: 'info' | 'error'; action?: { label: string; run(): void } }
interface Notice extends NoticeInput { id: string }
interface NoticeStore { show(input: NoticeInput): string; dismiss(id: string): void; dismissKey(key: string): void;
                        list(): readonly Notice[]; subscribe(listener: () => void): () => void }
function createNoticeStore(): NoticeStore;
function NoticeRegion(props: { store: NoticeStore }): JSX.Element;
```
Same `key` replaces in place. Newest 3 visible; older collapse into "+n more". The region is `role="status"`, `aria-live="polite"`, bottom-right, and never takes focus. No feature renders a modal (`<dialog>`, `aria-modal`, `role="dialog"`, `alert/confirm/prompt`); a test scans `src/`.

## 10. Test hook and assets
- With fake drivers, `boot()` sets `window.__pageOne = { ctx, notify(text, key?), runSelfTest(forceFail?) }` for browser tests. It is absent with the Tauri drivers.
- Bundled fonts: `@fontsource/inter`, `@fontsource/courier-prime` (SIL OFL). `src/assets/fonts.ts` exports `COURIER_PRIME_FILES {regular, italic, bold, boldItalic}` (local `.woff` URLs) and `loadBundledFont(url): Promise<Uint8Array>`. pdf-lib with `@pdf-lib/fontkit` embeds these `.woff` files (proven in Node, and in WebKit and Chromium by the `pdf-courier-prime` self-test check).

## 11. AI assistants (MCP) — PRD "AI assistants (MCP)", US-100 to US-112

Planned by the `plan-mcp` pull request; built by M1 (native), M2 (web logic), M3 (panel). Until a section is built, the names below are the contract both sides build against. A build session that needs a change returns BLOCKED.

### 11.1 Pieces
```
assistant (Claude Desktop, Claude Code, …)
   │  stdio: MCP, JSON-RPC 2.0, one message per line
   ▼
page-one --mcp          (same executable, no window; crate mcpbridge::stdio)
   │  local channel: Unix socket <settings>/mcp/sock, or \\.\pipe\page-one-mcp-<16 hex>   (no TCP)
   ▼
running app, native     (src-tauri/src/assistant.rs + mcpbridge::server: handshake, limits, schema validation)
   │  event app://assistant-request  ──►  webview  ──►  command assistant_respond
   ▼
webview                 (src/features/assistant: reads the open document, creates pending suggestions)
```
`initialize`, `tools/list`, and schema validation are answered by `mcpbridge` alone, so they work with the app closed. Only `tools/call` reaches the app.

### 11.2 Limits
Rust: `mcpbridge::limits`. TypeScript: `src/features/assistant/limits.ts`. Same names and values, except the rows marked "native only", which exist only in Rust (the webview never sees a connection).

| Name | Value | Enforced by |
|---|---|---|
| `MAX_CLIENTS` | 4 | server |
| `MAX_MCP_LINE_BYTES` | 1048576 | stdio |
| `MAX_FRAME_IN_BYTES` | 262144 (client → app) | server |
| `MAX_FRAME_OUT_BYTES` | 8388608 (app → client) | server, client |
| `CALL_TIMEOUT_MS` | 5000 (app's answer to one call) | server |
| `CONNECT_TIMEOUT_MS` | 1000 (client connect plus handshake; also the server's wait for a connection's `hello`, after which it closes the connection) | client, server |
| `MAX_HANDSHAKING` | 4, native only: connections accepted that have not yet sent their `hello`. One more is answered `{"type":"refused","code":"busy"}` at once and closed, without waiting for its `hello` | server |
| `MAX_CALLS_IN_FLIGHT` | 16, native only: calls one connection may have queued or relayed at once. A call over it gets `{"type":"result","id":…,"error":{"code":"busy"}}` at once (ahead of the queued answers), is never relayed, and the connection stays open | server |
| `MAX_PENDING_SUGGESTIONS` | 20 (pending and stale together) | webview |
| `MAX_SUGGESTION_TEXT_BYTES` | 65536 (UTF-8 of all text fields of one suggestion) | webview (and schema `maxLength` natively) |
| `MAX_NOTE_CHARS` | 280 | schema |
| `MAX_HEADING_CHARS` / `MAX_BEAT_TITLE_CHARS` | 200 | schema |
| `MAX_SUMMARY_CHARS` | 500 | schema |
| `MAX_BEAT_DESCRIPTION_CHARS` | 1000 | schema |
| `MAX_TITLE_FIELD_CHARS` | 500 (each field of `suggest_title_page`) | schema, webview |

The webview has no timers in this feature, so nothing is added to `src/core/constants.ts`. `maxLength` counts Unicode scalar values.

### 11.3 Endpoint and token
- Folders come from `fileio::resolve_folders` (the settings folder of section 5).
- macOS and Linux: socket `<settings>/mcp/sock`. The `mcp` folder is created mode 0700 before binding; the socket is set to 0600. A path longer than 103 bytes fails with `path_too_long`.
- Windows: `\\.\pipe\page-one-mcp-<first 16 hex of sha256_hex(lower-case %LOCALAPPDATA%)>`. `CreateNamedPipeW` with `FILE_FLAG_FIRST_PIPE_INSTANCE` (first instance only), `PIPE_REJECT_REMOTE_CLIENTS`, byte mode, and a security descriptor whose DACL has one entry: generic all for the current user's SID (from the process token). The first instance failing with access denied or pipe busy means `in_use`.
- Token: `mcp-token` in the settings folder, 64 lower-case hex characters (32 bytes from the operating system's random source via `getrandom`), mode 0600 on macOS and Linux, written atomically each time listening starts, removed when it stops.

### 11.4 Channel protocol (version 1)
UTF-8 JSON, one object per line (`\n`), no embedded newlines. A line over the frame limit closes the connection after `too_large` (sent if possible).

| Direction | Message |
|---|---|
| client → app | `{"type":"hello","protocol":1,"nonce":"<64 hex>","proof":"<64 hex>"}` — first message, within `CONNECT_TIMEOUT_MS` |
| app → client | `{"type":"welcome","protocol":1,"proof":"<64 hex>"}` or `{"type":"refused","code":"auth_failed"\|"busy"\|"protocol","message":"…"}` then close |
| client → app | `{"type":"call","id":<u32>,"tool":"<tool name>","args":{…}}` |
| app → client | `{"type":"result","id":<u32>,"ok":<tool output>}` or `{"type":"result","id":<u32>,"error":{"code":"<code>","message":"…"}}` |
| app → client | `{"type":"closing","code":"disabled"}` then close (setting turned off, or quitting) |

Proofs: `client = sha256_hex("page-one-mcp/1 client " + token + " " + nonce)`, `app = sha256_hex("page-one-mcp/1 app " + token + " " + nonce)` (`fileio::sha256_hex`). The nonce is 32 random bytes from the client. Calls on one connection are answered in order; the client sends one at a time.

**Error codes** (`AssistantErrorCode`, TypeScript and Rust `ErrorCode`, `snake_case` on the wire):

| Code | Raised by | Meaning |
|---|---|---|
| `app_unavailable` | client | no endpoint, connect refused, or handshake failed: "Page One is not running, or "Allow AI assistants" is off. Open Page One and turn it on in the AI assistant panel." |
| `auth_failed` | server | wrong proof |
| `busy` | server, webview | `MAX_CLIENTS` reached; webview: `new_script` while a New script dialog (the writer's or an earlier call's) is open |
| `in_use` | server start | another instance holds the endpoint |
| `path_too_long` | server start | socket path over 103 bytes |
| `protocol` | both | unexpected message or protocol version |
| `too_large` | both, webview | frame or suggestion text over its limit |
| `invalid_input` | stdio, server, webview | arguments fail the schema or the tool's rules; message names the property |
| `unknown_tool` | server | not one of the twelve tools (stdio answers JSON-RPC `-32602` instead) |
| `no_script` | webview | no script open |
| `read_only` | webview | script open read-only |
| `not_found` | webview | unknown `sceneId`, `number`, or `beatId` |
| `stale_base` | webview | `baseHash` differs from the scene's current hash |
| `limit_reached` | webview | `MAX_PENDING_SUGGESTIONS` reached |
| `timeout` | server | no answer from the webview within `CALL_TIMEOUT_MS` |
| `disabled` | server | listening stopped while the call was in flight |
| `internal` | any | unexpected failure, or `save_script`'s save failed; message holds no script text and no path |

### 11.5 MCP (stdio side)
- Transport: stdio, newline-delimited JSON-RPC 2.0. Standard output carries only protocol messages. Standard error carries diagnostics: error codes, tool names, counts, never arguments or results.
- Methods: `initialize`, `ping`, `tools/list`, `tools/call`. Notifications (`notifications/initialized`, `notifications/cancelled`, any other) get no reply. Anything else `-32601`.
- `initialize` result: `{"protocolVersion": <client's if in SUPPORTED_PROTOCOL_VERSIONS else "2025-11-25">, "capabilities": {"tools": {"listChanged": false}}, "serverInfo": {"name": "page-one", "title": "Page One", "version": <app version passed by lib.rs>, "icons": [{"src": "data:image/png;base64,<src-tauri/icons/128x128@2x.png>", "mimeType": "image/png", "sizes": ["256x256"]}]}, "instructions": "<text below>"}`. `SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]`.
- Instructions text: "Page One is a screenwriting app. These tools read the script open in Page One and suggest edits. Suggestions do not change the script unless the writer has turned on "Let AI write without asking" in Page One: otherwise the writer reviews each one in Page One and accepts or rejects it. When that setting is on, each suggest tool applies its edit at once (one undo step) and returns status "applied". Read a scene first and pass its hash as baseHash; a suggestion against text that has changed is refused or marked stale. save_script saves the open script and new_script starts a new one; the writer names it in Page One's save dialog."
- Errors: parse `-32700` (id null); invalid request or batch array `-32600`; line over `MAX_MCP_LINE_BYTES` `-32600` (line discarded); unknown method `-32601`; `tools/call` with an unknown tool name `-32602`.
- `tools/call` success: `{"content":[{"type":"text","text":<JSON of output>}],"structuredContent":<output>,"isError":false}`. Failure (schema, app, or channel): `{"content":[{"type":"text","text":"<code>: <message>"}],"isError":true}`.
- Each `tools/call` connects if not connected (one connection kept for the process), and reconnects once on a broken connection before returning `app_unavailable`.

### 11.6 Tools
Every input schema is `{"type":"object","additionalProperties":false, …}`. No tool takes or returns a file path. Common shapes: `Id` = string `^[A-Za-z0-9_-]{1,32}$` (a session block id, never written to the file); `Hash` = string `^[0-9a-f]{64}$`; `Note` = string, `maxLength` 280, optional, shown to the writer as the assistant's reason.

**Hashes.** A scene's text is `write` (section 2) of a document with no title page, no scratchpad, paper `null`, the open document's `eol`, and exactly the scene's blocks (`SceneInfo.blockIds`, in order). Its hash is `sha256Hex(text)`. A beat's anchor text is `write` of the beat block alone, the same way.

| Tool | Input (properties; required in bold) | Output |
|---|---|---|
| `get_script_summary` | none | `ScriptSummary` |
| `read_scene` | `sceneId`: Id, `number`: integer ≥ 1 — exactly one | `{id, number, heading, hash, text}` |
| `read_script` | none | `{text, hash, sceneCount}` — `text` is `write(model)` now, unsaved edits included |
| `list_suggestions` | none | `{suggestions: SuggestionInfo[]}` in creation order |
| `suggest_scene_body` | **`sceneId`**, **`baseHash`**: Hash, **`body`**: string ≤ 65536, `note` | `SuggestResult` |
| `suggest_new_scene` | `afterSceneId`: Id (with **`baseHash`**) or `atBeatId`: Id — exactly one; **`heading`**: string 1–200, no line break; **`body`**: string ≤ 65536 (may be empty); `summary`: string ≤ 500; `note` | `SuggestResult` |
| `suggest_scene_summary` | **`sceneId`**, **`baseHash`**, **`summary`**: string ≤ 500 (empty clears) , `note` | `SuggestResult` |
| `suggest_beat` | **`title`**: string 1–200, no line break; `description`: string ≤ 1000; `beforeBeatId`: Id or null (null or absent: at the end of the script); `note` | `SuggestResult` |
| `suggest_scene_heading` | **`sceneId`**, **`baseHash`**, **`heading`**: string 1–200, no line break, `note` | `SuggestResult` |
| `suggest_title_page` | `title`, `credit`, `author`, `source`, `copyright`: string ≤ 500, no line break; `contact`: string ≤ 500 — at least one; empty clears the field; `note` | `SuggestResult` |
| `save_script` | none | `{status: 'saved'}` |
| `new_script` | `beats`: Id (a beat template id in src/features/templates; free when absent) | `{status: 'waiting_for_writer'}` |

"Exactly one", "with `baseHash`", and "at least one" are checked by the validator after the schema (`invalid_input`); the JSON Schema lists the properties as optional and says so in their descriptions, because some clients handle `oneOf` poorly.

```ts
interface ScriptSummary {
  title: string | null;               // the title page's Title field, null when absent
  pageCount: number; wordCount: number;
  emptyBeats: string;                 // emptyBeatCount(doc).label
  pendingSuggestions: number;         // pending and stale
  scenes: { id: string; number: number; heading: string; summary: string; storyline: string | null; fixed: boolean;
            beatId: string | null; page: number; length: string /* formatEighths */; hash: string }[];
  beats: { id: string; number: number; title: string; description: string;
           status: 'no_scenes' | 'in_progress' | 'done'; length: string; sceneIds: string[] }[];
}
interface SuggestionInfo { id: string; kind: SuggestionKind; status: 'pending' | 'stale'; label: string;
                           sceneId: string | null; beatId: string | null; note: string }
interface SuggestResult { suggestionId: string; status: 'pending' | 'applied' }   // 'applied' only with assistant.writeWithoutAsking on
```
Every value in `ScriptSummary` comes from `src/core/derive` (`scenes`, `beats`, `emptyBeatCount`, `wordCount`, `formatEighths`) and `layout`; the handler copies, never computes. Tool descriptions (in `mcpbridge::tools`) say that suggest tools only propose.

Suggest rules (webview, in this order, first failure wins, nothing created on failure): `no_script`; `read_only`; ids exist (`not_found`); `baseHash` equals the current hash (`stale_base`); body parses with `read` to a document whose blocks are only non-heading `element` blocks and `raw` blocks, with empty title page, empty scratchpad, and paper `null` (else `invalid_input`); summary line breaks become spaces; heading text is stored upper-case (US-023); `MAX_SUGGESTION_TEXT_BYTES` (`too_large`); `MAX_PENDING_SUGGESTIONS` (`limit_reached`, only when the suggestion will wait). Requests are handled one at a time, in arrival order.

Direct write (US-108): with setting `assistant.writeWithoutAsking` on, a suggest tool that passes the rules is applied at once with the store's `applyNow` (the Accept path: `applySuggestion`, then `applyOutside`, one undo step; a `title_page` suggestion through `Files.setTitlePage`), is never listed as pending, and returns `status: 'applied'`. Both settings are read again after the checks (US-108-AC10): `assistant.enabled` off is `disabled`; `assistant.writeWithoutAsking` off makes a pending suggestion. When `applyNow` cannot apply (the script changed during the checks) the result is `read_only`, `not_found`, or `stale_base`, never `internal`. `save_script` and `new_script` ignore that setting. `save_script`: `no_script`, `read_only`, then `filesFor(ctx).saveNow()`; `false` is `internal`. `new_script`: `beats` must name a template in `src/features/templates` (`invalid_input`); while `newScriptDialogOpen(ctx)` (`newScriptFlow.ts`; true while the form's or a call's dialog is open), `busy`; otherwise it starts `startNewScript(ctx, beats)` (`src/features/files/newScriptFlow.ts`, the same function the New script form calls) and answers without waiting for it.

### 11.7 Native commands and events (M1; called only from `src/platform/tauri/assistant.ts`)

| Command | Arguments | Result |
|---|---|---|
| `assistant_set_enabled` | `{enabled: boolean}` | `AssistantStatus`. `true` starts listening if not already; `false` stops (11.4 `closing`, in-flight calls `disabled`, socket and token removed). A start failure is returned in `status.error`, not as a rejection |
| `assistant_status` | `{}` | `AssistantStatus` |
| `assistant_client_config` | `{}` | `{command: string, args: ["--mcp"]}`; `command` is `std::env::current_exe()` canonicalised, then on Windows made non-verbatim: a leading `\\?\UNC\` becomes `\\`, and any other leading `\\?\` is removed (plain string handling in `client_config`, no new crate). The Claude Desktop JSON and the Claude Code line both use this path |
| `assistant_respond` | `{requestId: number, outcome: {ok: Json} \| {error: {code, message}}}` | `null`; an unknown or expired `requestId` is ignored |

| Event | Payload |
|---|---|
| `app://assistant-request` | `AssistantRequest` — emitted once per validated call; the webview must answer with `assistant_respond` |
| `app://assistant-status` | `AssistantStatus` — on start, stop, failure, and each change in the client count |

Listening is off at launch. Nothing starts it but `assistant_set_enabled(true)`. Quitting (`RunEvent::Exit`) stops it.

Launch: `lib.rs` `run()` first checks `mcpbridge::is_mcp_invocation(&argv)` (true when any argument after the program is exactly `--mcp`); if so it calls `mcpbridge::run_main(version)` and exits with its code before `launch::parse_args` and before Tauri starts. No window, no plugin, no file grant.

### 11.8 Web contracts (M2, M3)

Driver (`src/platform/types.ts`, real `src/platform/tauri/assistant.ts`, fake `src/platform/fake/assistant.ts`):
```ts
type AssistantToolName = 'get_script_summary' | 'read_scene' | 'read_script' | 'list_suggestions' | 'suggest_scene_body'
  | 'suggest_new_scene' | 'suggest_scene_summary' | 'suggest_beat' | 'suggest_scene_heading'
  | 'suggest_title_page' | 'save_script' | 'new_script';
type AssistantErrorCode = 'app_unavailable' | 'auth_failed' | 'busy' | 'in_use' | 'path_too_long' | 'protocol' | 'too_large'
  | 'invalid_input' | 'unknown_tool' | 'no_script' | 'read_only' | 'not_found' | 'stale_base' | 'limit_reached'
  | 'timeout' | 'disabled' | 'internal';
interface AssistantRequest { requestId: number; tool: AssistantToolName; args: { [key: string]: Json } }
type AssistantOutcome = { ok: Json } | { error: { code: AssistantErrorCode; message: string } };
interface AssistantStatus { listening: boolean; clients: number; error: { code: AssistantErrorCode; message: string } | null }
interface AssistantClientConfig { command: string; args: string[] }
interface AssistantDriver {
  setEnabled(on: boolean): Promise<AssistantStatus>;
  status(): Promise<AssistantStatus>;
  clientConfig(): Promise<AssistantClientConfig>;
  onRequest(cb: (r: AssistantRequest) => void): () => void;
  respond(requestId: number, outcome: AssistantOutcome): Promise<void>;
  onStatus(cb: (s: AssistantStatus) => void): () => void;
}
interface Platform { /* … */ assistant: AssistantDriver }
```
Fake controls: `FakeAssistant.call(tool, args): Promise<AssistantOutcome>` (emits a request with the next id and resolves with the webview's `respond`), `.enabledCalls: boolean[]`, `.listening`, `.clients`, `.config` (default `{command: '/Applications/Page One.app/Contents/MacOS/page-one', args: ['--mcp']}`), `.failNextEnable(code, message)`, `.emitStatus(s)`.

Suggestions (`src/features/assistant/types.ts`, store `suggestionsFor(ctx)` in `src/features/assistant/store.ts`):
```ts
type SuggestionKind = 'scene_body' | 'new_scene' | 'scene_summary' | 'beat' | 'scene_heading' | 'title_page';
type Anchor =
  | { kind: 'scene'; id: BlockId; text: string }   // the scene's text (11.6) when the suggestion was made
  | { kind: 'beat'; id: BlockId; text: string }    // the beat's anchor text
  | { kind: 'end' }                                // suggest_beat at the end: never stale
  | { kind: 'title_page'; text: string };         // `write` of a document holding only the title page, when made
type Suggestion = { id: string /* 'a1', 'a2', … never reused in a session */; seq: number; source: 'ai_assistant'; note: string; anchor: Anchor } & (
  | { kind: 'scene_body'; body: Block[]; bodyText: string }
  | { kind: 'new_scene'; where: 'after_scene' | 'in_beat'; heading: string; summary: string; body: Block[]; bodyText: string }
  | { kind: 'scene_summary'; summary: string }
  | { kind: 'beat'; title: string; description: string }
  | { kind: 'scene_heading'; heading: string }
  | { kind: 'title_page'; fields: { key: 'Title' | 'Credit' | 'Author' | 'Source' | 'Copyright' | 'Contact'; value: string }[] });
type SuggestionStatus = 'pending' | 'stale';
interface SuggestionItem { suggestion: Suggestion; status: SuggestionStatus; label: string;   // 'Replace body of scene 4', …
                           before: string; after: string }                                   // plain text for the preview
interface SuggestionsStore {
  items(): readonly SuggestionItem[];          // creation order
  subscribe(listener: () => void): () => void;
  accept(id: string): 'accepted' | 'stale' | 'missing';
  reject(id: string): void;
  acceptAll(): { accepted: number; stale: number };
  clear(): void;
  applied(): readonly AppliedItem[];          // US-108-AC7: edits applied at once, in order; cleared with the store
}
interface AppliedItem { id: string; seq: number; kind: SuggestionKind; label: string }
function suggestionsFor(ctx: AppContext): SuggestionsStore;
function applySuggestion(model: Doc, s: Suggestion): Doc | null;   // pure; null when stale (anchor text differs or anchor gone)
function sceneText(model: Doc, sceneId: BlockId, layout: LayoutResult): string | null;
function handleAssistantRequest(ctx: AppContext, r: AssistantRequest): Promise<AssistantOutcome>;
```
- Staleness compares anchor **text**, synchronously, on every document change; the stored hash is only for `baseHash` on creation. Undo that restores the text makes the suggestion pending again.
- Accept: `applySuggestion(activeEditor().model(), s)`, then `applyOutside(view, next)` (section "Outside changes": paragraph-level, one transaction, one undo step through `applyAsOneStep`). The normal save scheduler writes the file. No snapshot, no `outside_change_applied` log line.
- Positions: `new_scene` `after_scene` goes after the anchor scene's last block; `in_beat` goes after the beat's last scene, or directly after the beat when it has none (as US-053-AC1). `beat` with `beforeBeatId` goes directly before that beat (as `insertBeat`); without, at the end.
- The store clears when `filesFor(ctx).state().path` changes.
- `Files` (`src/features/files/controller.ts`) gains `setTitlePage(fields: TitleField[]): boolean` (sets the open script's title page as the Title Page view does, a step outside the undo history, and notifies `subscribe` listeners so an open Title Page view re-reads its fields; false with no script or read-only) and `saveNow(): Promise<boolean>` (false when the save failed).
- Setting `assistant.writeWithoutAsking` (`src/settings/assistant-direct.ts`, boolean, default `false`, section `AI assistants`, label "Let AI write without asking"); `ASSISTANT_DIRECT_DESCRIPTION` in `src/features/assistant/text.ts` is US-108-AC6's text. Notice key `assistant-applied`.
- `export const ASSISTANT_SETTING_DESCRIPTION: string` (M2, in `src/features/assistant/text.ts`, re-exported from `src/features/assistant/index.ts`): the exact text of US-100-AC7. `SettingDef` has no description field; the panel (M3) shows this text under the switch (US-100-AC8). The panel's memory sentence (US-105-AC9) is M3's literal.
- Notice key `assistant-suggestions`. Setting `assistant.enabled` (`src/settings/assistant.ts`, boolean, default `false`, section `AI assistants`). Startup `src/startup/assistant.ts` calls `setEnabled` only as US-100-AC2 says and routes `onRequest` to `handleAssistantRequest`, then `respond`.
- Panel (M3): `src/features/assistant/panel/`, mounted once in `src/app/App.tsx`; opened by command `view.assistant` "AI assistant" (View menu) and the notice's Review action, through `openAssistantPanel()` exported by the panel module.

Log events (`src/platform/log.ts`, M2), `LogArea` gains `'assistant'`:
```ts
  | { type: 'assistant_access'; result: 'started' | 'stopped' | 'failed'; error: string | null }
  | { type: 'assistant_call'; tool: string; result: 'ok' | AssistantErrorCode }
  | { type: 'suggestion'; action: 'created' | 'accepted' | 'rejected' | 'stale' | 'applied'; kind: SuggestionKind }
```

### 11.9 Crate `mcpbridge` (M1)
`src-tauri/crates/mcpbridge`, a workspace member with no Tauri dependency; `cargo test -p mcpbridge` runs on the Linux, macOS, and Windows CI runners. MCP is implemented by hand (JSON-RPC 2.0 over stdio, the four methods above); the `rmcp` SDK is not used (see the planning pull request).

Dependencies, all already in `src-tauri/Cargo.lock` at these exact versions, so no new crate is downloaded:
```toml
[dependencies]
serde = { version = "=1.0.230", features = ["derive"] }
serde_json = "=1.0.157"
getrandom = "=0.2.17"
fileio = { path = "../fileio" }
[target.'cfg(windows)'.dependencies]
windows-sys = { version = "=0.61.2", features = ["Win32_Foundation", "Win32_Security", "Win32_Security_Authorization", "Win32_Storage_FileSystem", "Win32_System_Pipes", "Win32_System_Threading", "Win32_System_IO"] }
```
Public items `src-tauri/src` uses (others are M1's choice):
```rust
pub const SUPPORTED_PROTOCOL_VERSIONS: [&str; 4];
pub fn is_mcp_invocation(argv: &[String]) -> bool;
pub fn run_main(app_version: &str) -> i32;                    // real stdin/stdout/stderr, real endpoint
pub fn run_stdio(input: impl BufRead, output: impl Write, diag: impl Write, conn: &mut dyn Connector, app_version: &str) -> i32;
pub trait Connector { fn call(&mut self, tool: &str, args: &serde_json::Value) -> Result<serde_json::Value, ToolError>; }
pub trait Relay: Send + Sync + 'static { fn call(&self, tool: &str, args: serde_json::Value, timeout: Duration) -> Result<serde_json::Value, ToolError>; }
pub struct ToolError { pub code: ErrorCode, pub message: String }
pub enum Endpoint { Unix(PathBuf), Pipe(String) }
pub fn endpoint(folders: &fileio::Folders, platform: fileio::Platform, env: impl Fn(&str) -> Option<String>) -> Result<Endpoint, ToolError>;
pub struct Listener;                                          // start(endpoint, token_dir, relay, on_status) -> Result<Listener, ToolError>; stop(self); clients()
pub fn client_config(exe: &Path) -> ClientConfig;             // { command: String, args: Vec<String> }; strips the Windows verbatim prefix (11.7)
pub fn tools_list() -> serde_json::Value;                     // the tools/list result
pub fn validate(tool: &str, args: &serde_json::Value) -> Result<(), ToolError>;
```
