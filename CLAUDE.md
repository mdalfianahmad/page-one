# Page One

## Stack (locked)
Tauri 2 (Rust shell) · React + TypeScript + Vite · ProseMirror editor · pdf-lib with fontkit · Vitest, Playwright (WebKit and Chromium), `cargo test`. Targets: macOS 12+ on Apple silicon, Windows 10 21H2+ x64. Public repository; CI on GitHub Actions.

## File conventions
- Requirements: `PRD.md`. Read only the sections your brief names. Criterion IDs (`US-014-AC3`) are permanent.
- Exact signatures: `CONTRACTS.md`. Appearance: `DESIGN.md` and `design/`. Testing rules: `TESTING.md`.
- Handoff: `NOTES.md` (serial sessions), `notes/<session>.md` (parallel sessions).
- Never read `CONTEXT.md`, `SESSIONS.md`, `SETUP.md`, or `MANUAL.md` unless your brief says to. They are for the owner.
- Session briefs are in `briefs/`. Read only the one you were given. `AUTOPILOT.md` is for the orchestrator only.

## Session rules
- One agent per brief, fresh context each time. Nobody is available to answer questions: decide from the PRD and record the decision, or return BLOCKED as your brief says. If context trends past about 60%, stop and report NOT DONE with what remains.
- Work on a new branch from current `origin/main`. Never commit to `main`. Open a pull request; never merge it. Only the orchestrator merges (`AUTOPILOT.md`), after an independent review and green checks.
- Test first: write the test named with its criterion ID, run it and record the failure, then write the code.
- Test names start with the criterion ID: `test('US-020-AC1: ...')`. In Rust: `// @covers US-071-AC2` above the test.
- Run targeted tests while iterating. Full suite and production build once, before the gate.
- Use short tool output (dot reporter, `git diff --stat`). Do not paste full logs. Delegate exploration and noisy output to subagents; a research subagent is read-only.
- Stay inside your brief's file scope. Do not edit `package.json`, the lockfile, or `CONTRACTS.md` unless your brief lists them.
- A brief's rule beats a general habit. `PRD.md` beats a mockup.

## Architecture rules (every session)
- Only files under `src/platform/tauri/` import `@tauri-apps/*`. Everything else uses the driver interfaces in `src/platform`.
- The webview has no file-system permission. File access goes through the native `fileio` commands.
- Nothing is fetched at runtime except the update check. Fonts are bundled.
- Scene numbers, lengths, statuses, and counts come only from `src/core/derive`.
- Layout comes only from `src/core/layout`. No other code wraps lines or breaks pages.
- All timing goes through the `clock` driver and `src/core/constants.ts`. No test reads the real clock, the real version, or the current year.
- No modal dialogs. Use notices and the log. The log never contains script text.
- Features register themselves by adding a file to a registry folder (`src/commands`, `src/settings`, `src/views`, `src/selftest/checks`). Never edit a shared list.
- Never create a release, tag, or secret. Never write `[skip ci]` in a commit message. Handoff files name variables, never values.
- State plainly when something was not verified in a real browser engine or in the built app.
