# Notes

Handoff between sessions. Each session appends a section of at most 20 lines: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values. Parallel sessions write to `notes/<session>.md` instead; S3 merges those in here.

## Prep (before S0)
- Repository holds planning documents, mockups, one fixture, and the three scripts in `scripts/`. No code yet.
- Update endpoint is fixed: `https://github.com/mdalfianahmad/page-one/releases/latest/download/latest.json`.
- Owner has not yet generated the update signing key. Until `docs/RELEASING.md` exists (S2) and the owner follows it, the public key in the app configuration is a throwaway.
- The build runs unattended as a chain of chats, one step each (`AUTOPILOT.md`). Nobody answers questions mid-session: decide from the PRD and record it, or return BLOCKED.

## S0 · Foundation: web core
- Exists: Vite + React + TS web core; Vitest (`npm test`), Playwright WebKit+Chromium on the production build (`npm run e2e`), ESLint, typecheck; CI `.github/workflows/ci.yml` (job `web`).
- `CONTRACTS.md` is the authority for every signature: model + builders (`src/core/model`), Fountain/layout/merge/derive interfaces (types in `src/core/model/interfaces.ts`), drivers (`src/platform/types.ts`), native command table, log, registries, settings, notices.
- Fakes: `createFakePlatform()` in `src/platform/fake` (clock with `advance`/`setWall`, in-memory fs with grant rules and `failNext`). Lifecycle: `src/platform/lifecycle.ts`.
- Registries: drop a file in `src/commands`, `src/settings`, `src/views/<id>/index.tsx`, `src/selftest/checks`; collected by `src/app/registries.ts` via `import.meta.glob`. Menus come from `buildMenus(commands())`.
- `boot()` (`src/app/boot.ts`) uses fakes unless given a platform; S1 passes the Tauri platform. With fakes it sets `window.__pageOne` for browser tests.
- Lint bans: `@tauri-apps/*` outside `src/platform/tauri/**`; `Date.now`, `new Date()`, `performance.now`, `setTimeout`/`setInterval`, `alert/confirm/prompt` in `src` outside `src/platform/**`.
- Build targets `safari15.4`, `chrome110`; `npm run build` runs the compat scan (`tests/compat/eslint.compat.config.js`). `GUARDED_APIS` there allowlists `navigator.connection` (feature-detected by react-dom).
- Fonts: `@fontsource/inter`, `@fontsource/courier-prime` (.woff for PDF via `src/assets/fonts.ts`); pdf-lib+fontkit proven by the `pdf-courier-prime` self-test check.
- Fixtures: `npm run fixtures` (seed 120). `feature-120.fountain` page count is estimated by the generator; W-B's golden records the real count.
- `tests/log-scenarios/*.ts` are the open/edit/conflict log scenarios for US-093-AC3; sessions that build opening, editing, and outside changes should make them drive the real code.
- Sandbox: set `PW_CHROMIUM_PATH` to the preinstalled Chromium; WebKit lacks system libraries here and runs in CI only.
- Deferred to S1: Tauri drivers in `src/platform/tauri/`, Rust, US-095-AC1/AC2/AC4.

## S1 · Foundation: desktop shell
- Plan (as executed): US-095-AC1 → AC2 → AC4. Rust `launch` crate tests, then JS self-test/driver tests, then config and CI tests; then code.
- Exists: `src-tauri/` Cargo workspace (app `page-one` + crates `fileio`, `launch`), `tauri.conf.json` (complete bundle/updater/CSP config), `capabilities/default.json` (no fs permission), icons from `design/icon.svg`.
- `fileio`: every operation returns `not_implemented`; W-D fills bodies in `crates/fileio` and keeps `src-tauri/src/commands.rs` as thin adapters. `cargo test -p fileio -p launch` runs anywhere (no Tauri).
- Real drivers: `createTauriPlatform()` in `src/platform/tauri/index.ts`; native rejections become `DriverError`. `WindowBounds` are logical pixels.
- Desktop entry: `src-tauri/vite.config.ts` rewrites the single `boot()` in `src/main.tsx` to `startTauri(boot)` (`src/platform/tauri/start.ts`). Keep exactly one `boot()` call there or the desktop build fails. A later session may replace this with an explicit selection in `main.tsx`.
- Self-test: `--self-test <path>` (+ `--self-test-fail`). Zero results fail; a 180 s native timeout writes `selftest-timeout`. CI judges runs with `src-tauri/scripts/selftest-verify.mjs`.
- CI (`ci.yml`): `changes` → `native` (Linux/macOS/Windows) and `app` (macOS Apple silicon `aarch64-apple-darwin` bundle `app`, Windows x64 bundle `nsis`), each self-test run twice. `workflow_call` is on: S2's release workflow should call `ci.yml` so release builds run the self-test (US-095-AC4 release half).
- PR builds pass `--config src-tauri/tauri.ci.conf.json` (updater artifacts off: no signing key). Release builds need `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (S2, owner).
- Updater public key in `tauri.conf.json` is a throwaway; its private half was discarded. Owner replaces it (SETUP.md part B).
- `app_build_info.fallback` reads the build-time variable `PAGE_ONE_UPDATE_FALLBACK` (`1` = true); S2 decides how release builds set it.
- Still `not_implemented`: `dialog_*` (tauri-plugin-dialog is registered), `shell_*`, `app_relaunch` (tauri-plugin-process is registered).
- Sandbox: the app crate cannot be compiled here (no webkit2gtk); it was type-checked by `cargo check --target x86_64-pc-windows-msvc` without the updater plugin. The real build and self-test are CI only.

## Owner decision · startup registry (after S2 BLOCKED)
- New registry `src/startup/*.ts` (`StartupDef {name, start(ctx)}`), run by `boot()` after settings load. Features that act at launch, on wake, on a timer, or at quit add a file there; never edit `boot()`.
- Quit path is `createQuit(ctx)` in `src/app/startup.ts`: before-quit tasks, then `lifecycle.registerAtQuit` steps in order, then window close. `boot()` routes the window's close request to it.
- S2 brief now creates `src/startup/update.ts` and may move the updater driver into `src/platform/tauri/updater.ts`.

## Owner decision · folders move to W-D (after second S2 BLOCKED)
- US-004-AC3 and US-005-AC1 need the app to resolve its settings, snapshots, and log folders. That is native code, so both moved from S2 to W-D.
- S2 writes `docs/INSTALL.md` with a `## Folders` placeholder. W-D resolves the folders in one `fileio` function, wires it through `src-tauri/src/commands.rs` (no signature change), fills that section, and tests the document against the function.

## Owner decision · US-071-AC3 split (after W-D STOPPED)
- US-071-AC3 needs both native and app code. W-D closes the native half: the `fileio` write error carries the operating system's text and the path, the file stays unchanged, and a retry succeeds.
- S5 closes the app half: the document stays editable, a notice shows the error text and path, and saving retries every 10 seconds through the `clock` driver.

## S2 · Release and updates (merged from notes/S2.md)
- Exists: update machine `src/features/update` started by `src/startup/update.ts`; setting `update.automatic` (default on, `src/settings/update.ts`); Help commands "Check for updates" and "Version x.y.z" (`src/commands/update.ts`); updater driver `src/platform/tauri/updater.ts`; `.github/workflows/release.yml`; `docs/INSTALL.md`, `docs/RELEASING.md`.
- Update state (last completed check, dismissed fallback versions) lives in `update-state.json` in the settings folder, not in settings.
- A signature failure counts as a completed check (no hourly re-download); a network failure does not.
- `release.yml` also runs on pull requests that touch it, as an unsigned dry run that uploads nothing.
- US-006-AC3 is exercised through the drivers the editor will use (editor not built yet).
- Open for the owner: on Windows the NSIS updater exits the app during install; whether it relaunches afterwards (with the script argument) is undocumented. Check during US-006-MC2.

## W-A · Fountain reader and writer (merged from notes/W-A.md)
- `src/core/fountain/index.ts`: `read(text | bytes)` (never throws; strict UTF-8 for bytes) and `write(doc)`. `write(read(x)) === x`: every byte lands in the head, a block's `src` (incl. trailing blank lines), or the closing `/* page-one` block.
- Head and closing-block bytes live in a WeakMap (`meta.ts`) keyed by the Doc and its `titlePage` array. Editors must keep the `titlePage` array (or the Doc) when the title page is unchanged, or it is rewritten canonically.
- Editing a block: remove its `src`; only that block's bytes change. Dialog is one block per line; action is one block per paragraph (lines joined with `\n`).
- Canonical forcing on write: `@` character, `.` heading, `>` transition, `!` action. Escapes `\*`, `\_`, `\\` are literal.
- File-note reasons: `classify.ts` `REASON`. Self-test check `fountain-round-trip`.
- US-072-AC3 "modification time unchanged" in the app depends on the save path writing only on change (later sessions).

## W-B · Page layout engine (merged from notes/W-B.md)
- `layout(doc, {paper})` in `src/core/layout/index.ts` per CONTRACTS.md. Extra exports: `relayout(previous, doc, {paper}, fromBlock)` (blocks before `fromBlock` must be the same unchanged objects; else a full layout), `pageNumberLabel(page)` (`null` on page 1, else `{text: '2.', col: 73}`), `COLUMNS`.
- Builder-document goldens: `tests/golden/layout/*.json`, generator `tests/core/layout/golden.ts` (`seededScript`, `goldenHash`). Self-test check `layout-engine`.
- Decisions: a break inside one speech (dialog, then parenthetical or dialog) also adds `(MORE)` / `(CONT'D)`; when no break on a page satisfies the rules, the page is filled as far as it fits; an empty document is one page with no lines; a character cue followed by action stays with that action's first line.

## W-C · Sync logic (merged from notes/W-C.md)
- `src/core/sync` exports exactly `merge3`, `createSaveScheduler`, `createChangeDetector`, `snapshotDue`, `snapshotsToPrune`, `recoveryFileName`, `sha256Hex` (plain TypeScript, no `crypto.subtle`).
- `merge3`: theirs = file on disk, ours = app text. Line endings follow theirs (then base, then ours). A conflict's text is our paragraph's exact bytes, trailing blank lines included.
- Scheduler: a failed save leaves the content dirty; it does not run the 10 s retry (`SAVE_RETRY_MS` belongs to the saving feature, S5). Detector swallows read errors; the caller's `read` should log them.
- `snapshotDue(null, now)` is true. `recoveryFileName` strips the final extension and compares names without case.

## W-D · Native file access (merged from notes/W-D.md)
- `src-tauri/crates/fileio`: grants and canonical path checks, read, atomic temp-then-rename save (single-flight per path, Windows replace retry), siblings, snapshots, app data, recent list, polling watcher (raw events, no settling), folder resolution. No new crates (SHA-256, PRNG, watcher in std).
- US-071-AC3: native half closed (OS error text and path, file unchanged, retry succeeds). S5 owns the notice, editability, and the 10 s retry.
- Folders: macOS `$HOME/Library/Application Support/com.mdalfianahmad.pageone` (+`/snapshots`) and `$HOME/Library/Logs/com.mdalfianahmad.pageone`; Windows `%APPDATA%\com.mdalfianahmad.pageone` (+`\snapshots`) and `%LOCALAPPDATA%\com.mdalfianahmad.pageone\logs`; Linux (dev/CI) logs in `$XDG_STATE_HOME/<id>/logs`.
- Later sessions call `fileio::grant_script(path)` from the dialog, file-drop, and launch-argument code (not wired yet). The native recent list is `native/recent-scripts.txt` in the settings folder, out of `appdata_*` reach.
- `appdata_*` acts only on regular files directly in its area folder; folders, symlinks, app folder names (any case), and names ending in `.` are refused.
- US-071-AC5's real-lock test is `cfg(windows)`: CI only. Not verified in the built app.

## S3 · Core integration
- Plan (written before code): US-096-AC1..AC8 (`src/core/derive/index.ts`; `tests/core/derive/derive.test.ts`, source scan `tests/core/derive/scan.test.ts`), then US-040-AC4 and US-041-AC4 (goldens `tests/golden/fixtures/*.json`; Node `tests/core/integration/fixtures.test.ts`; self-test check `src/selftest/checks/core.ts`; browsers `tests/e2e/core-integration.spec.ts`), then `test:all`, this merge of `notes/*`, LEDGER.md.
- Exists: `src/core/derive` exports `scenes`, `beats`, `emptyBeatCount`, `wordCount`, `formatEighths` per CONTRACTS.md. It is the only place scene numbers, lengths, statuses, and counts are computed; `tests/core/derive/scan.test.ts` fails on a copy anywhere else in `src/`. Views and features call derive; they never count.
- Lengths use `LINES_PER_PAGE[doc.paper ?? 'letter']`; each blank line counts with the line after it. Display: `formatEighths` (`6/8`, `1 4/8`, `2`, and `0/8` for a beat with no scenes).
- Decisions: a heading with no text starts no scene but ends the one before; a scene after an act belongs to the nearest beat above even across the act; raw blocks (notes, unsupported content) count no words but do count lines in their scene.
- Fixture goldens: `late-shift` (letter, 2 pages) hash; `feature-120` (letter, 114 pages, not 120: the generator estimates) page count, first line of every page, and their hash. Self-test check `core-integration` verifies both plus late-shift's derived numbers in each engine and in the built app.
- `npm run test:all`: typecheck, lint, unit, e2e (build + compat + Playwright), cargo `fileio` and `launch`, serially.
- Not verified here: Playwright WebKit (sandbox lacks system libraries) and the built app's self-test (CI only).

## S4 · Script editor (NOT DONE: gate 3 failed, no PR; branch `s4-script-editor`)
- Plan (written late, see gate 3): US-020 (table data file, schema, lossless mapping, keys), US-021 (element bar), US-022 (hints), US-023 (upper case), US-024 (auto parenthetical), US-026 (emphasis), US-027-AC1/AC2 (one history), US-028 (paste). Unit tests in `tests/features/editor/` (jsdom, real keymap and paste handlers), browser tests in `tests/e2e/editor/`.
- Exists: `src/features/editor` (`createScriptEditor`, `activeEditor()`, `toModel`/`toEditorDoc`, `TRANSITIONS` data table, `scriptHistory` + `undoScript`/`redoScript`/`applyAsOneStep`). `src/views/script` mounts it; with fake drivers it sets `window.__pageOneEditor` for browser tests.
- Mapping: an unedited line keeps the very Block object it was read from (`src` included); the `integrity` plugin drops it on any edit (marks too), gives new/split/pasted lines fresh ids, and upper-cases edited Scene Heading/Shot/Character/Transition text. Read text is only shown upper case (CSS).
- One undo history: element changes, emphasis, pastes, and auto parenthetical are their own undo steps (`ownStep`). Outline and outside changes (S6, S10) should call `applyAsOneStep`; never add another `history()`.
- Decisions: Enter at the start of a line with text opens an empty line of the same element above; plain-text paste makes one Action line per non-empty line; beats, acts, and notes are shown as non-editable rows and are not pasted; key hints sit at the bottom of the Script view (the app footer belongs to `src/app`).
- Kept: the `probe-editor` textarea, rendered only with fake drivers, so `tests/e2e/foundation.spec.ts` (US-094-AC1, not in S4's scope) still passes. A later session should point that test at the real editor and remove the probe.
- Gate (item by item): 1 PASS (all 25 in `src/features/editor`, `src/views/script`). 2 PASS (every ID named; first lines: transitions.test.ts:20,48,62; keys.spec.ts:20; element-bar.test.ts:9,19,31; chrome.spec.ts:41; hints.test.ts:9,15; upper-case.test.ts:16,33,43,51; parenthetical.test.ts:7,17,26; emphasis.test.ts:14,39,57; undo.test.ts:8; clipboard.test.ts:7,24,33). 3 FAIL: the implementation was drafted before the tests; red runs were captured afterwards with the implementation removed from the tree (`Test Files 9 failed (9)`; Playwright chromium `46 failed`), which is not "before the implementation existed". 4 PASS (121/283 covered; no S4 criterion uncovered; US-027-AC3..5 are S6/S10). 5 PASS (tests assert element types, text, cursor, focus, file text, ids, layout line text; US-023-AC4 display checked by `innerText` in the browser). 6 PASS except WebKit: key handling ran in Chromium on the production build only. 7 PASS (`npx vitest run tests/features/editor`: 58 passed; `playwright --project=chromium tests/e2e/editor`: 46 passed). 8 PASS except WebKit (vitest 260/260, 47 files; Playwright chromium 51 passed; WebKit: host lacks system libraries, and CI runs only on a pull request; cargo fileio+launch ok). 9 PASS (typecheck, lint, build + compat clean). 10 PASS (47 unit files run = 47 on disk; 4 spec files). 11 PASS (only `src/features/editor/**`, `src/views/script/**`, `tests/features/editor/**`, `tests/e2e/editor/**`, NOTES.md). 12 PASS (no manifest change; no new browser API). 13 PASS with the probe and test hook named above. 14 none unclosed in code; WebKit unverified. 15 key hints placement above.
- Not verified: Playwright WebKit, the built app, and appearance (element bar, page columns, scene band, hints) — a human should look at the Script view at 1024×640 and 1440×900.

## S5 · Opening, creating, saving (BLOCKED; no PR; branch `s5-opening-creating-saving`)
- Plan (as executed, test first per story): US-003 → US-010 → US-011 → US-012 → US-013 → US-070 → US-078 + US-071-AC3 + US-007-AC2. jsdom tests in `tests/features/files/` that boot the real App on fakes; `tests/e2e/files/start.spec.ts` covers US-003-AC2.
- Red runs before code: US-003-AC1 (1 failed), US-003-AC2 (chromium 1 failed), US-010 (7 failed of 7), US-011 (8 of 8), US-012 AC2/3/5/6 (4 failed), US-013 AC1/3, US-070 AC2/3/4, US-071-AC3 + US-078 (8 failed). Green on first run because earlier code already met them: US-003-AC3 (S1 config; the test fails on a full-screen copy), US-012-AC1/AC4, US-013-AC2, US-070-AC1, US-007-AC2.
- What exists: `src/features/files/controller.ts` (`filesFor(ctx)`: create, open, recent list, switching, autosave through `createSaveScheduler`, 10 s retry using `SAVE_RETRY_MS`, missing-file watch, merge on reappearance, Save a copy as, before-quit save, Ctrl/Cmd+S). `src/views/start` (view `start`, order 0, which hosts the Script view once a script is open). `src/features/filenotes`, `src/features/templates/*.json`, `src/commands/file.ts`.
- BLOCKER: the start screen is now the launch view (US-003-AC1), so 47 existing Chromium e2e tests that expect the editor at launch fail: `tests/e2e/editor/*` (through `support.ts`) and `tests/e2e/foundation.spec.ts` (US-094-AC1 probe). Those files belong to S0/S4 and are outside S5's scope. The smallest fix is to add these to S5's "May edit": `tests/e2e/editor/support.ts` and `tests/e2e/foundation.spec.ts`, so they open a new script through the start screen first. Also consider `src/startup/files.ts`. Without it, launch, drop, and quit wiring has to start from the start view's mount.
- Decisions: a path the OS hands over while the app runs arrives through the window driver's file-drop event, because no other driver event exists. "Bring the window forward" has no driver method, so opening the script that is already open does nothing. US-070-AC2 is read as "every change is on disk within 5 s" (W-C scheduler). US-007-AC2 holds when typing pauses; during continuous typing the bound is 5 s. At quit, a missing script is written back to its last known path. A conflicting reappearance is held (never saved over) with a notice.
- Native gap: `dialog_*` are still `not_implemented` in `src-tauri`, so in the built app New and Open show an error notice until a native session fills them in.
- Not verified: Playwright WebKit, the built app, and appearance of the start screen and File notes.
## Owner decision · S5 scope (after S5 STOPPED)
- US-003-AC1 makes the start screen the first view, so the shared editor e2e setup and the US-094-AC1 test must open a script through it. S5 may edit `tests/e2e/editor/support.ts` and `tests/e2e/foundation.spec.ts` for that only, and may create `src/startup/files.ts`.
- No brief implemented the native `dialog_*` commands. S5 implements the bodies of `dialog_open_script` and `dialog_save_script` in `src-tauri/src/commands.rs` (no signature change).
- Still unassigned: `shell_*` and `app_relaunch` bodies. Whichever later session first needs one implements it; the ledger must list any left `not_implemented`.

## Owner decision · S5 native wiring (after second S5 STOPPED)
- The dialog commands run off the main thread and need an `AppHandle`, so `dialog_open_script` and `dialog_save_script` may become `pub async fn` with an injected `AppHandle`. IPC arguments are unchanged, and the S1 config test's pattern accepts `pub (async )?fn`.
- No session owned the native `app://file-drop` event or the launch-argument grant. S5 now wires both in `src-tauri/src/lib.rs`, because US-011-AC1 needs them in the built app.

## S5 · Opening, creating, saving (PR opened; branch `s5-opening-creating-saving`)
- All 33 criteria closed; see the PR for the gate. Earlier BLOCKED runs are summarised in the first S5 section above.
- Native: `dialog_open_script`/`dialog_save_script` are `pub async fn (app: AppHandle, ...)` (IPC arguments unchanged) using the dialog plugin, `.fountain` filter, `fileio::grant_script`. `lib.rs` grants the launch-argument script (canonical path replaces the argument; a refused grant keeps it so the webview reports the missing file), and on a window drop or macOS `RunEvent::Opened` grants each `.fountain` path and emits `app://file-drop {path}`.
- The S1 config test now accepts `pub (async )?fn` for commands.
- Not covered natively: a second launch with a script while the app runs on Windows (needs a single-instance plugin, i.e. a dependency); on macOS a cold "Open With" arrives as an event that may precede the webview's listener. Both belong to the owner's US-011-MC1 check.
- Type-checked here with `cargo check --target x86_64-pc-windows-msvc` in a scratch copy without the updater; the macOS branch could not be checked here (objc build script needs the SDK). Real build, WebKit e2e, and appearance: CI / owner only.

## S6 · Outside changes (plan, written before code)
- Order: US-073 (detector wiring, paragraph-level apply, cursor, scroll, one undo step, self-save, focus re-check, the three event shapes) → US-027-AC3/AC4 → US-074 (merge with unsaved edits, recovery file before the change, notice) → US-075 → US-007-AC1 → US-076 (snapshot before apply, periodic snapshot at save, prune, names, open folder command) → US-077 (guide asset, command, real-reader test).
- Files: `src/features/outside/{index,apply,snapshots,guide}.ts`, `src/commands/outside.ts`, `src/assets/PAGE-ONE-FORMAT.md`; connection points in `src/features/files/controller.ts`.
- Tests: `tests/features/outside/*.test.tsx` (jsdom, real App on fakes, fake clock; a recording wrapper is the fs call log), `tests/e2e/outside/scroll.spec.ts` (US-073-AC3, needs real layout).

## S6 · Outside changes (gate passed; PR opened)
- Exists: `src/features/outside` (`createOutside` per open script: W-C detector, snapshot of the previous text, `merge3` with unsaved edits, recovery file `<name>.recovered-<n>.fountain` holding the writer's whole version before the change, notice key `outside-recovered`; `apply.ts` diffs blocks by content and replaces only differing runs in ONE `applyAsOneStep` transaction, keeps the cursor's line or the nearest surviving element above, keeps the first visible line in place; `snapshots.ts` per-context snapshot store, due at save time by wall clock; `guide.ts`). Commands `src/commands/outside.ts`: "Open snapshots folder", "Save format guide next to script". Guide: `src/assets/PAGE-ONE-FORMAT.md`.
- Controller connection points (`src/features/files/controller.ts`): session `outside` and `base` fields; watcher events (modify/create, and rename/remove when the file is still there) go to the detector; window focus re-checks; each successful save feeds the snapshot policy; the reappearance path snapshots first and applies through `applyOutside` instead of `editor.load`; an adopted outside title page/paper/scratchpad/eol is assigned onto the editor's base document.
- Native: `shell_open_folder` (log, settings, a granted script's folder, its snapshot folder; created if missing; `open` / `explorer` / `xdg-open`, spawned and reaped on a thread) and `shell_open_release_page` (plain versions only) in `src-tauri/src/commands.rs`. Their tests (`mod shell_tests`, unix) cannot run in CI (app crate needs the webview library; CI runs `-p fileio -p launch`); here they ran in a scratch crate built from the shell section of `commands.rs` (red `0 passed; 7 failed`, green `7 passed`). App crate type-checked with `cargo check --target x86_64-pc-windows-msvc` in a scratch copy without the updater.
- Red runs: US-073 `Tests 7 failed | 2 passed (9)`; US-073-AC3 chromium `1 failed (Received 160)`; US-074 `Tests 5 failed | 1 passed (6)`; US-076 `Tests 8 failed (8)`; US-077 `Tests 6 failed (6)`. Late red runs for US-073-AC3, US-074-AC2/AC3 accepted by the owner (below).
- Decisions: the recovery file holds the writer's whole script text; if the snapshot or recovery file cannot be written the change is not applied (error notice, log); US-077-AC2's "Data storage and privacy" read as "Fountain file format"; US-073-AC5/US-076-AC7 native halves are W-D's tests.
- Known limit: the S4 integrity plugin strips `src` from lines an outside change inserts or replaces, so those lines are written back canonically; an outside lower-case Character is upper-cased.

## Owner decision · S6 (after S6 STOPPED)
- US-076-AC4 needs `shell_open_folder`. S6 implements the bodies of all `shell_*` commands in `src-tauri/src/commands.rs`, so they are no longer unassigned. `app_relaunch` is still unassigned.
- S6's late failing runs are accepted, as S4's were: code for US-073-AC3 and US-074-AC2/AC3 was written before its tests, and failure was shown afterwards by removing or disabling the code. New work in S6 stays strictly test-first.

## S7 · Pages in the editor (PR opened; branch `s7-pages-in-the-editor`)
- Plan (as executed, test first per story): US-042 (Node repagination budget, decoration markers, status bar) → US-043 (paper command, save, default setting) → US-030 (zoom setting, toolbar, View commands). jsdom tests in `tests/features/pages/` boot the real App on fakes; browser tests in `tests/e2e/pages/pages.spec.ts`.
- Exists: `src/features/pages` (`createPagination` cache: incremental `relayout` from the first changed block, markers as widget decorations, `pageAt`; `pagesPlugin` stateless view plugin; `attachPages(editor, ctx, onStatus)`; `activePages()`), settings `paper.default` (letter) and `view.zoom` (100), commands `pages.zoom-in/out/reset`, `pages.paper-letter/a4` (View menu).
- Script view: status bar (`Page n of m`, paper label, then the key hints); zoom `<select aria-label="Zoom">` right of the formatting bar; page frame lengths scale by CSS `--zoom` (calc), never the layout.
- Markers take no layout space (a dashed rule in the blank line above a page's first line, page number at right, `(MORE)`/`NAME (CONT'D)` at left), so moving breaks never move text (keeps S6's US-073-AC3 anchoring green).
- How paper reaches the file: the Script view's `attachPages` wraps the editor's `load` to keep the loaded document (the files session's `base`), `setPaper` sets its `paper` and dispatches a `setDocAttribute` step (no line changes, not in undo) so the save scheduler writes it.
- Decisions: a script with no `paper:` line follows the settings default (a new script records nothing until the writer picks a paper); an explicit pick is always written.
- Not verified: Playwright WebKit (sandbox lacks libraries), the built app, and appearance (markers, status bar, zoom control).

## S8 · Autocomplete, find, navigator (plan, written before code)
- Order: US-025 (autocomplete: AC5 elements, AC2 prefixes, AC3 locations/times, AC7 fixed lists, AC1 names + Enter to Dialog, AC4 Esc, AC6 partial names) → US-029 (find: AC1 highlight/n of m/next/previous, AC2 case and emphasis, AC3 No results) → US-031 (navigator: AC1 grouped list, AC3 current scene, AC2 click scrolls and places cursor, AC4 collapse below 1100).
- Files: `src/features/autocomplete/{suggest,plugin,index}.ts` + css; `src/features/find/{search,plugin,FindBar,index}` + css; `src/commands/find.ts`; `src/features/navigator/{model,Navigator,index}` + css; mount points in `src/views/script/index.tsx` and `script.css`.
- Tests: jsdom on the real App and fakes in `tests/features/{autocomplete,find,navigator}/`; real-layout checks (scroll, 1024×640 overlay) in `tests/e2e/navigate/`.

## S8 · Autocomplete, find, navigator (gate passed; PR opened; branch `s8-autocomplete-find-navigator`)
- Exists: `src/features/autocomplete` (`attachAutocomplete(view, {layout})`, stateless view plugin; `suggest.ts` pure lists: fixed transitions, times of day, heading prefixes `INT.`/`EXT.`/`INT./EXT.`/`EXT./INT.`), `src/features/find` (`attachFind(view)`, `activeFind()`, `FindBar`, decorations `.find-match`/`.find-current`), `src/features/navigator` (`attachNavigator(editor, {layout})` store + `Navigator` aside), `src/commands/find.ts` (Edit menu: Find, Find next, Find previous).
- Script view mount points: `.nav-toggle` button ("Show scenes", shown below 1100px) first in the toolbar; Find button right of the formatting bar; `FindBar` under the toolbar; `.script-body` row holding the navigator aside and `.script-scroll`.
- Keys: on an open list Enter accepts and, only for a value that finishes the line (name, transition, shot, time of day), Enter's one element transition follows; a heading opening or location stays on the line (`INT. `, `LAUNDROMAT - `, then the times list opens). Tab only accepts. Esc closes the list first and is otherwise left to the app (focus mode can use it). Ctrl/Cmd+F, Ctrl/Cmd+G, Shift+Ctrl/Cmd+G in the editor; Enter/Shift+Enter/Esc in the find field.
- Data: locations and times come from `scenes()` in `src/core/derive`; names and shots are read from the document's Character and Shot lines on each keystroke (derive has no names function; nothing is stored). Lines typed and left without Enter or an accepted suggestion are excluded until finished (US-025-AC6), as is the line being typed.
- Navigator groups follow `beats()`/`scenes()`; scenes above the first beat form an "Unassigned" group (the Outline session owns US-056). Plugin views are rebuilt on `editor.load`, so view plugins that report must also report when created.
- Not verified: Playwright WebKit (sandbox lacks libraries; CI runs it), the built app, and appearance (list popover, find bar, navigator, collapsed overlay).

## S9 · Outline: beats and cards (plan, written before code)
- Order: US-050 (AC1 rows and cards, AC2 header, AC3 status chips, AC4 1024×640) → US-056 (AC1 Unassigned row, AC2 Add beats, AC3 template after content) → US-051 (AC1 insert, AC2 rename/describe saved, AC3 reorder with scenes, AC4 delete keeps scenes, AC5 undo) → US-052 (AC1 Done only with scenes, AC2 `[[beat: done]]` saved/restored, AC3 no-scenes keeps the note) → US-054 (AC1 summary saved, AC2 break to space, AC3 clear) → US-053 (AC1 Write this beat, AC2 count once heading has text, AC3 empty heading removed).
- Files: `src/features/outline/{store,ops,Outline}.ts(x)` + `outline.css`; `src/views/outline/index.tsx` (mounts a hidden ScriptEditor that the files controller attaches, so the Outline edits the open script through that editor's one undo history; no copy is kept).
- Tests: jsdom on the real App and fakes in `tests/features/outline/*.test.tsx`; real-layout checks (1024×640, cards to the right) in `tests/e2e/outline/outline.spec.ts`.

## S9 · Outline: beats and cards (NOT DONE: gate 3 failed for US-056-AC1 only; no PR; branch `s9-outline`)
- Exists: `src/features/outline` (`attachOutline` store: rows and cards from `beats`/`scenes`/`emptyBeatCount` of `src/core/derive`, refreshed by a view-prop plugin; `ops.ts`: `applyTemplate`, `insertBeat`, `updateBeat`, `moveBeat`, `deleteBeat`, `setSummary`, `startScene`, `undo`/`redo`, each one `applyAsOneStep`; `actions.ts`; `write.ts` `writeThisBeat`; `Outline.tsx`; `outline.css`). `src/views/outline` mounts a hidden ScriptEditor that `filesFor(ctx).attach` hands the open script, so the Outline edits the one document through that editor's one history; it keeps no copy.
- Controls: header `+ Beat` (end), per beat Add above / Up / Down / Delete, Done checkbox (disabled with no scenes), title/description/summary fields commit on blur or Enter (line breaks become spaces, an empty title is refused), Mod+Z / Mod+Shift+Z / Mod+Y outside text fields, "Add beats" (Free, Story Spine) when the script has no beats, "Write this beat" on an empty beat.
- Decisions: reorder uses ProseMirror delete+insert of the beat's span (beat line up to the next beat or act) in one undo step; moved scene lines lose `src` and are written canonically. Free adds one beat titled "New beat". "Write this beat" clicks the top bar's Script switcher inside `flushSync` (the app exposes no view-switch API), attaches the new editor, and inserts the empty heading at the end of the beat's span without an undo step or save. Undo history does not survive a view switch (each view's editor `load`s the script: pre-existing S5 behaviour).
- Gate: 1 PASS (21/21 in the files above). 2 PASS (tests/features/outline: plan 9,25,30; unassigned 13,21,30; beats 18,34,45,71,86; done 14,28,44; summary 13,23,31; write-beat 17,32,44; e2e/outline/outline.spec.ts 18 (US-050-AC1), 33 (US-050-AC4), 58 (US-053-AC1)). 3 FAIL: the Unassigned row (two lines in `store.ts`) was drafted in the US-050 commit before US-056-AC1's test; its first run passed (`Tests 2 failed | 1 passed (3)`); the lines were removed, the red run taken (`Tests 3 failed (3)`), then restored. Every other criterion was red before its code: US-050 `Tests 3 failed (3)` + chromium `2 failed`; US-051 `Tests 5 failed (5)`; US-052 `Tests 3 failed (3)` (AC3's first draft passed on S3 derive + US-051 delete; it was strengthened to check the Done control, then red before the control existed); US-054 `Tests 3 failed (3)`; US-053 `Tests 3 failed (3)` (its browser check was added after the code). 4 PASS (225/283; no S9 criterion uncovered; US-055, US-027-AC5 etc. belong to S10+). 5 PASS (tests assert rows, cards, chips, header text, file bytes after the debounce, block order and ids, cursor line and focus, bounding boxes). 6 PASS (no copy: store keeps only the last derive result; delete removes only the beat node; Done guarded in `actions.setDone` and disabled in UI; counts/status/lengths from derive; templates from `src/features/templates`). 7 PASS (`npx vitest run tests/features/outline`: 20 passed). 8 PASS except WebKit (vitest 394/394, 77 files; Playwright chromium 67 passed; cargo fileio+launch ok; WebKit: sandbox lacks system libraries, CI runs it only on a PR). 9 PASS (typecheck, lint, build + compat clean). 10 PASS (77 unit files run = 77 on disk; 10 spec files). 11 PASS (only scope files + NOTES.md). 12 PASS (no manifest change; no new browser API). 13 PASS (read-only guard and no-script empty Outline justified by the non-negotiables). 14 none in code; WebKit unverified. 15 none.
- Not verified: Playwright WebKit, the built app, and appearance of the Outline.
- Owner decision needed: accept US-056-AC1's late red run (as for S4/S6) so a session may open the PR from `s9-outline` unchanged, or rebuild S9.

## S10 · Outline: moves, shape, storylines, acts (plan, written before code)
- Order: US-055 (AC1 drag scene above scene, AC2 drag into beat, AC3 Move menu = drag, AC4 one undo, AC5 pre-scene text stays) → US-058 (AC2 assign saved as note, AC1 create/rename/delete, AC3 rename one step, AC4 delete keeps scenes, AC5 colours + name, AC6 unseen name listed on reload) → US-057 (AC1 widths, AC2 grouped + dashed gap, AC3 accessible name, AC4 click scrolls) → US-059 (AC1 off for new, AC2 insert named act, AC3 remove keeps all, AC4 file with acts opens on, AC5 no acts required) → US-027-AC5 (undo per Outline action).
- Files: `src/features/outline-moves/{ops,MoveMenu,drag}.ts(x)`; `src/features/storylines/{list,ops,Storylines,StorylineLabel}.ts(x)` + css; `src/features/storyshape/StoryShape.tsx` + css; `src/features/acts/{ops,Acts}.ts(x)` + css; mount points in `src/features/outline/Outline.tsx` (card label + Move menu, strip, storylines panel, act rows and toggle).
- Tests: jsdom on the real App and fakes in `tests/features/{outline-moves,storylines,storyshape,acts}/`; real drag and real widths/scroll in `tests/e2e/outline-moves/`.
