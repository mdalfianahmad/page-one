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
                         summary?: string; storyline?: string;   // only when type === 'scene_heading'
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
function heading(text: SpanInput, extra?: { summary?: string; storyline?: string }): ElementBlock;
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
                      eighths: number; page: number; summary: string; storyline: string | null }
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
interface Platform { kind: 'tauri' | 'fake'; fs; dialog; window; updater; shell; log; clock }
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
