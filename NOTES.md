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
