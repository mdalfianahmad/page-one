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

## S3 · Core integration
Plan (written before code): US-096-AC1..AC8 (`src/core/derive/index.ts`; tests `tests/core/derive/derive.test.ts`, source scan `tests/core/derive/scan.test.ts`), then US-040-AC4 and US-041-AC4 (fixture goldens `tests/golden/fixtures/*.json`; Node tests `tests/core/integration/fixtures.test.ts`; self-test check `src/selftest/checks/core.ts`; browser tests through that check in `tests/e2e/core-integration.spec.ts`), then the `test:all` script, NOTES.md merge of `notes/*`, LEDGER.md regeneration.
