# Page One — session plan

**For the owner.** No coding session reads this file. It tells you which session to run next and gives you the text to paste.

## Who reads what

| File | Read by | When |
|---|---|---|
| `CLAUDE.md` | every session, automatically | every turn |
| `PRD.md` | every session | only the sections its prompt names |
| `CONTRACTS.md` | sessions after S0 | written by S0; exact signatures |
| `TESTING.md`, `DESIGN.md`, `design/` | sessions | when their prompt names them |
| `NOTES.md`, `notes/` | sessions | start and end of each session |
| `SESSIONS.md` (this file) | you | when you start each session |
| `SETUP.md` | you | once before S0, then as it tells you |
| `MANUAL.md` | you | when a manual check is due |
| `LEDGER.md` | you | to see how much is built |
| `CONTEXT.md` | you, or a curious reader | never required |

## The order

```
S0  Foundation: web core
 |
S1  Foundation: desktop shell
 |
 +--> S2   Release and updates        \
 +--> W-A  Fountain reader and writer  |
 +--> W-B  Page layout engine          |  run these five at the same time
 +--> W-C  Sync logic                  |  (their files do not overlap)
 +--> W-D  Native file access         /
 |
S3  Core integration        (after all of W-A to W-D are merged; S2 may still be open)
S4  Script editor
S5  Opening, creating, saving
S6  Outside changes
S7  Pages in the editor
S8  Autocomplete, find, navigator
S9  Outline: beats and cards
S10 Outline: moves, shape, storylines, acts
S11 Title page, scratchpad, focus mode, themes
S12 Export
S13 Window, keyboard, and audit
 |
QA pass by you, then two or three fix sessions
```

Each session assumes every session above it is merged and CI is green on `main`.

## The sessions

| # | Scope | Criteria | Model | Mode |
|---|---|---|---|---|
| S0 | Foundation: web core | 12 | Opus (top tier) | serial |
| S1 | Foundation: desktop shell | 3 | Opus (top tier) | serial |
| S2 | Release and updates | 29 | Opus (top tier) | parallel |
| W-A | Fountain reader and writer | 15 | Opus (top tier) | parallel |
| W-B | Page layout engine | 6 | Opus (top tier) | parallel |
| W-C | Sync logic | 12 | Opus (top tier) | parallel |
| W-D | Native file access | 9 | Opus (top tier) | parallel |
| S3 | Core integration | 10 | Opus (top tier) | serial |
| S4 | Script editor | 25 | Opus (top tier) | serial |
| S5 | Opening, creating, saving | 32 | Opus (top tier) | serial |
| S6 | Outside changes | 28 | Opus (top tier) | serial |
| S7 | Pages in the editor | 9 | Sonnet (mid tier) | serial |
| S8 | Autocomplete, find, navigator | 14 | Sonnet (mid tier) | serial |
| S9 | Outline: beats and cards | 21 | Sonnet (mid tier) | serial |
| S10 | Outline: moves, shape, storylines, acts | 21 | Opus (top tier) | serial |
| S11 | Title page, scratchpad, focus mode, themes | 17 | Sonnet (mid tier) | serial |
| S12 | Export | 13 | Sonnet (mid tier) | serial |
| S13 | Window, keyboard, and audit | 7 | Opus (top tier) | serial |

Model choice follows risk, not size. Opus for anything where a mistake loses text, breaks the file format, or is hard to undo, and for the final audit. Sonnet for screens built against a clear specification.

Ledger: S0, S3, and S13 regenerate `LEDGER.md`. To check progress at any time, ask any session to run `python3 scripts/coverage_check.py PRD.md tests src src-tauri`.

## How to run one session

1. Do the steps in `SETUP.md` part A once, before S0.
2. Start a new Claude Code session on the repository `mdalfianahmad/page-one`.
3. Set the model named in the table **before** you paste anything. Never change model mid-session.
4. Paste the session's prompt from below, whole.
5. The session shows a plan and waits. Read it. Reply `OK`, or say what to change.
6. Wait for the final message. **Read the `VERDICT` line first.**
   - `Session complete. PR: ...` → go to step 7.
   - `NOT DONE` → read which items failed. You may answer once in the same session if it is a one-line decision. If that does not finish it, close the session and start a fresh one with the follow-up template at the end of this file.
   - No item-by-item gate report at all → treat as failed.
7. Start a **fresh** session (Opus), paste the review prompt with the pull request number filled in.
8. If the review says `VERDICT: merge` and the pull request shows green checks on GitHub, open the pull request on GitHub and press **Merge pull request**, then **Confirm merge**. Otherwise use the follow-up template.
9. Spot-check one thing yourself now and then: pick a criterion from the pull request's table and read its test.

For the five parallel sessions: start all five after S1 is merged, each in its own session. Merge their pull requests in any order. If GitHub reports a merge conflict, stop and ask; the plan says there should be none.

## What prep already checked

- **Buildability review:** 9 defects found in the PRD and fixed in `PRD.md` before any session ran. The main ones: file access rules that would have blocked the app's own temporary and recovery files; criteria that named "the packaged app on macOS 12 and Windows 10" which no cloud session can observe (now an in-app self-test in CI plus your manual checks); a log, a notice component, and a settings store that stories relied on but none created; an "empty scene heading" that Fountain cannot store; a rule that would have made the app rewrite a file the writer had not touched; undefined clocks for the 10-minute and 24-hour rules; no protection against reading a file while an AI tool is halfway through writing it; scene summaries placed where other Fountain apps would not recognise the heading; and counts shown in several places with no single owner.
- **Coherence check:** every one of the 283 automated criteria has exactly one owning session. Four criteria were moved because their original session ran before the thing they test existed. Beat templates moved from S9 to S5 because creating a script needs them first.
- **Disjointness:** `scripts/check_disjoint.py scripts/wave-manifest.json` reports all five parallel sessions disjoint.

## Things no session does

- Publishing a release, pushing a version tag, adding repository secrets, generating the update key. These are yours; `docs/RELEASING.md` (written by S2) gives the steps.
- The 21 manual checks in `MANUAL.md`.
- Choosing a licence for the repository.

## After the last session: the QA pass

No session can see the app. Every screen was checked by structure and in test browsers, not by eye. So:

1. Install the build from CI on your Mac and your Windows machine.
2. Go through every screen and flow once, at a small and a large window size, in light and dark. Write every problem into **one** list. Do not send them to a session one at a time.
3. Bring the list back here. It gets clustered into two or three fresh fix sessions, the same way this plan was made.

If the same visual defect shows up on several screens, it is fixed once in the shared component.

---

# Prompts

Paste one whole block per session. Nothing in them needs filling in.

## S0 · Foundation: web core

Model: **Opus (top tier)**. Run alone.

````text
SESSION S0 · Foundation: web core

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s0-foundation`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Foundation services. Do not read the whole file. Also read: TESTING.md; DESIGN.md (sections 1 to 3). If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Create the project skeleton every later session builds on: toolchain, test harness, shared types, platform driver interfaces with fakes, the four registries, the settings store, notices, the log, the self-test runner (web side), fixtures, the app shell with empty views, web CI, and CONTRACTS.md.
Criteria to close (12): US-093-AC1, US-093-AC2, US-093-AC3, US-093-AC4, US-094-AC1, US-094-AC2, US-094-AC3, US-094-AC4, US-095-AC3, US-095-AC5, US-090-AC1, US-090-AC2.
Out of scope: No Tauri or Rust code (S1). No Fountain reader, layout engine, merge logic, or editor. No release workflow.

FILE SCOPE
Creates:
- package.json
- package-lock.json
- tsconfig*.json
- vite.config.ts
- vitest.config.ts
- playwright.config.ts
- eslint.config.js
- index.html
- src/**
- tests/**
- fixtures/feature-120.fountain
- fixtures/messy-ai.fountain
- scripts/make-fixture.*
- .github/workflows/ci.yml
- CONTRACTS.md
May edit:
- NOTES.md
- LEDGER.md
- README.md
- TESTING.md (fill in real commands only)
- .gitignore
- tests for your own criteria
- the handoff file named above
Must not touch:
- src-tauri/**
- PRD.md
- SESSIONS.md
- SETUP.md
- MANUAL.md
- CONTEXT.md
- DESIGN.md
- design/**
- fixtures/late-shift.fountain

NON-NEGOTIABLES
- Install every dependency the whole build needs now, with exact versions: React, TypeScript, Vite, Vitest, Playwright, fast-check, axe for Playwright, ESLint with a browser-compatibility rule, the ProseMirror packages (model, state, view, transform, keymap, history, commands), pdf-lib, @pdf-lib/fontkit, @tauri-apps/api, @tauri-apps/cli, the Tauri updater, process, and dialog plugins, and font packages for Inter and Courier Prime (regular, bold, italic, bold italic). Later sessions are forbidden to edit the manifests. If you are unsure whether a later session needs a package, add it.
- No file outside `src/platform/tauri/` imports `@tauri-apps/*`. Enforce with a lint rule and show the rule failing once.
- The four registries collect files by folder glob. If you find yourself writing a list a later feature must edit, stop.
- Fonts are bundled from the installed packages. If you are about to write a URL to a font or script host, stop.
- Prove now that pdf-lib with fontkit embeds the bundled Courier Prime file and produces a one-page PDF, in Vitest, Playwright WebKit, and Playwright Chromium, on the production build. If it does not work with the packaged font format, STOP and report options. No feature may depend on this unproven.
- CONTRACTS.md states exact TypeScript signatures for the document model and builders, the Fountain, layout, merge, and derive interfaces, every platform driver, and the name, arguments, result, and error shape of every native command. Four parallel sessions will read only that file and the PRD; anything missing there becomes a guess.
- The log interface has no parameter that can carry script content.
- No test reads the real clock, the real app version, or the current year. Everything time-based uses the `clock` driver.
- The production build targets Safari 15.4 and Chromium 110, and the compatibility scan must be shown failing once on a planted newer API.

STOP AND ASK
Stop and ask me before:
- Any ambiguity in the PRD's Shared contracts that would change a signature.
- A font or library whose licence is not permissive (fonts must be SIL OFL).
- Playwright unavailable in the sandbox AND failing in CI.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Show the harness red: break one assertion target, paste the failing summary, restore, paste the passing summary.
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e`, `npm run build`.
- CI cost: public repository, free. Expect 2 to 4 workflow runs.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty (this session installs the dependencies: list them instead). If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S1 · Foundation: desktop shell

Model: **Opus (top tier)**. Run alone.

````text
SESSION S1 · Foundation: desktop shell

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s1-foundation`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Foundation services; Native file access (the Owns and Depends lines only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Wrap the web core in a Tauri 2 app: the Rust shell, the complete app and bundle configuration, the native file module as a skeleton with every command signature from CONTRACTS.md returning a `not_implemented` error, the real platform drivers, the app icon set from `design/icon.svg`, the `--self-test` mode, and CI jobs that build the app on macOS (Apple silicon) and Windows and run the self-test.
Criteria to close (3): US-095-AC1, US-095-AC2, US-095-AC4.
Out of scope: No bodies for the native file commands (W-D). No update logic or release workflow (S2). No feature UI.

FILE SCOPE
Creates:
- src-tauri/**
- src/platform/tauri/**
- tests/config/**
May edit:
- .github/workflows/ci.yml (add the app build and self-test jobs)
- CONTRACTS.md (native section only, to record anything the framework forced)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- package-lock.json
- src/core/**
- PRD.md
- every planning document

NON-NEGOTIABLES
- The webview is granted no file-system permission. All file access goes through the native file module's commands. If you are adding an fs permission to a capabilities file, stop.
- The native file module is its own crate with no Tauri dependency, so `cargo test -p fileio` runs without any system webview library.
- Apple silicon only: the macOS target is `aarch64-apple-darwin`. No universal or x86_64 macOS build.
- Configuration, complete now: app identifier `com.mdalfianahmad.pageone`; minimum macOS 12.0; ad-hoc signing identity `-`; x64 NSIS installer in current-user mode with the WebView2 download bootstrapper; `.fountain` file association; window starts windowed with minimum size 1024×640; updater endpoint `https://github.com/mdalfianahmad/page-one/releases/latest/download/latest.json`, `createUpdaterArtifacts` true, Windows install mode `passive`; a content security policy with no remote scripts or frames.
- The updater public key in the configuration is a throwaway test key; the owner replaces it later (SETUP.md part B). Its private half is discarded. If you are about to commit a private key or a password, stop.
- The self-test must be able to fail: CI runs it once normally (expects exit 0) and once with `--self-test-fail` (expects non-zero).
- Do not create a release, a tag, or a repository secret.
- Check current Tauri 2 documentation (v2.tauri.app) for every configuration key before writing it. Do not write a key from memory.

STOP AND ASK
Stop and ask me before:
- The macOS CI runner cannot launch the built app for the self-test.
- You cannot confirm which runner label gives an Apple silicon macOS machine.
- A configuration value in this brief has no equivalent in the current Tauri version.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- `cargo test -p fileio` (here if cargo exists, otherwise in CI).
- The app build and both self-test runs happen only in CI. Cite the run URLs.
- CI cost: free (public repository). App builds are slow; cap yourself at 8 app-job runs and stop to report if you need more.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Denial and failure paths tested.
   Evidence: for every refusal or failure in scope, the test proving the refusal AND that nothing changed.
[ ] 7. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 8. Targeted tests green.
   Evidence: command and result summary.
[ ] 9. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 10. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 11. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 12. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 13. No external resource was created or changed.
   Evidence: confirm no release, tag, secret, repository setting, or account was created or altered; list every setup step discovered, for SETUP.md.
[ ] 14. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 15. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 16. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 17. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/17. Session complete. PR: <link>` or `VERDICT: n/17. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S2 · Release and updates

Model: **Opus (top tier)**. Runs in parallel with the other wave sessions.

````text
SESSION S2 · Release and updates

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s2-release-and-updates`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Distribution and updates; Opening, creating, saving (criterion US-007-AC3 only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md (notices). If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Automatic update as a state machine behind the `updater` driver, its setting and menu command, the per-platform fallback, the release workflow, and the install and release documents.
Criteria to close (29): US-001-AC1, US-001-AC2, US-002-AC1, US-002-AC2, US-004-AC1, US-004-AC2, US-004-AC3, US-005-AC1, US-005-AC2, US-006-AC1, US-006-AC2, US-006-AC3, US-006-AC4, US-006-AC5, US-006-AC6, US-006-AC7, US-006-AC8, US-006-AC9, US-006-AC10, US-006-AC11, US-006-AC12, US-008-AC1, US-008-AC2, US-008-AC3, US-008-AC4, US-009-AC1, US-009-AC2, US-009-AC3, US-007-AC3.
Manual checks in this area (US-001-MC1, US-001-MC2, US-001-MC3, US-001-MC4, US-002-MC1, US-002-MC2, US-002-MC3, US-004-MC1, US-004-MC2, US-005-MC1, US-005-MC2, US-006-MC1, US-006-MC2, US-009-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No feature UI beyond the update notice, the setting, and the Help menu entries. Do not publish a release or push a tag: the owner does that.

FILE SCOPE
Creates:
- src/features/update/**
- src/settings/update.ts
- src/commands/update.ts
- tests/features/update/**
- tests/config/release/**
- .github/workflows/release.yml
- docs/INSTALL.md
- docs/RELEASING.md
- notes/S2.md
May edit:
- src-tauri/tauri.conf.json (updater and bundle keys only; list each change)
- src/platform/tauri/updater.ts
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- package-lock.json
- src/core/**
- src-tauri/crates/**
- .github/workflows/ci.yml
- NOTES.md
- LEDGER.md

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, STOP and tell me: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- The app never quits or restarts by itself while a script is open. Install happens only on "Restart now" or when the writer quits. If you are calling install or relaunch from a timer or a check result, stop.
- An update that fails signature verification is discarded and the installed version keeps running.
- A version equal to or lower than the installed one is never installed.
- All timing goes through the `clock` driver. No test waits in real time.
- The release workflow reads the update signing key only from the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, never prints them, and creates a DRAFT release. Publishing is a human step.
- Never write the text `[skip ci]` in any commit message.
- The check and download carry no script content, file name, or identifier.
- `docs/RELEASING.md` gives the owner literal, one-at-a-time steps for: generating the update key, adding the two secrets, replacing the public key in the configuration, releasing dummy versions 0.0.1 and 0.0.2, and performing the manual checks US-004-MC1, US-004-MC2, and US-006-MC2. Confirm each command against current Tauri documentation.

STOP AND ASK
Stop and ask me before:
- The updater cannot defer installation to quit on a platform. Report with options; do not invent a workaround.
- Any step would need a real secret, tag, or published release.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- All update behaviour is tested through the fake `updater` driver with a fake clock.
- Configuration tests read the built configuration.
- Lint the workflow file if a workflow linter is available.
- CI cost: free. The release workflow itself is not run by you.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Denial and failure paths tested.
   Evidence: for every refusal or failure in scope, the test proving the refusal AND that nothing changed.
[ ] 7. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 8. Targeted tests green.
   Evidence: command and result summary.
[ ] 9. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 10. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 11. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 12. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 13. No external resource was created or changed.
   Evidence: confirm no release, tag, secret, repository setting, or account was created or altered; list every setup step discovered, for SETUP.md.
[ ] 14. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 15. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 16. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 17. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/17. Session complete. PR: <link>` or `VERDICT: n/17. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `notes/S2.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## W-A · Fountain reader and writer

Model: **Opus (top tier)**. Runs in parallel with the other wave sessions.

````text
SESSION W-A · Fountain reader and writer

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `w-a-fountain-reader-and-writer`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Fountain file format. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
`read(text)` and `write(doc)` for the Fountain conventions in the PRD, with byte-exact round trip and file notes for everything unsupported.
Criteria to close (15): US-098-AC1, US-098-AC2, US-098-AC3, US-098-AC4, US-098-AC5, US-098-AC6, US-098-AC7, US-098-AC8, US-098-AC9, US-098-AC10, US-098-AC11, US-072-AC1, US-072-AC2, US-072-AC3, US-072-AC4.
Out of scope: No file access, no UI, no layout. Do not change the document model.

FILE SCOPE
Creates:
- src/core/fountain/**
- tests/core/fountain/**
- src/selftest/checks/fountain.ts
- notes/W-A.md
May edit:
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- package-lock.json
- src/core/model/**
- CONTRACTS.md
- NOTES.md
- LEDGER.md
- any file not listed under Creates

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, STOP and tell me: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- `write(read(x))` equals `x` byte for byte for every fixture and for 1,000 inputs from a fixed random seed. If a test needs a tolerance, stop.
- After editing one block, only that block's bytes differ in the output.
- `read` never throws, on any input.
- For documents made with the builders, `read(write(doc))` gives the same element types and text: canonical output must read back as what was written.
- Reading `feature-120.fountain` takes under 200 ms in Node. No pattern with catastrophic backtracking.

STOP AND ASK
Stop and ask me before:
- A Fountain rule in the PRD conflicts with the published Fountain syntax in a way that changes how a valid file is read. List the cases and ask.
- You believe the document model needs a new field.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Property tests use fast-check with a fixed seed.
- Targeted: `npx vitest run tests/core/fountain`.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `notes/W-A.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## W-B · Page layout engine

Model: **Opus (top tier)**. Runs in parallel with the other wave sessions.

````text
SESSION W-B · Page layout engine

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `w-b-page-layout-engine`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Page layout. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
`layout(doc, {paper})` and an incremental re-layout, implementing the column table and page break rules, with golden files for documents made with the builders.
Criteria to close (6): US-040-AC1, US-040-AC2, US-040-AC3, US-041-AC1, US-041-AC2, US-041-AC3.
Out of scope: No Fountain reading (build test documents with the builders). No PDF, no editor decorations. The fixture golden hashes US-040-AC4 and US-041-AC4 belong to S3.

FILE SCOPE
Creates:
- src/core/layout/**
- tests/core/layout/**
- tests/golden/layout/**
- src/selftest/checks/layout.ts
- notes/W-B.md
May edit:
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- package-lock.json
- src/core/model/**
- CONTRACTS.md
- NOTES.md
- LEDGER.md
- any file not listed under Creates

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, STOP and tell me: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- The engine is a pure function of the document and paper size. No DOM, no canvas, no `Intl`, no locale-dependent call. If you reach for a browser API, stop.
- Width is counted in Unicode code points, one column each.
- Incremental re-layout from any block gives exactly the same pages as a full layout (property test, fixed seed).
- A 120-page builder-made document lays out in under 200 ms in Node.
- Every page break rule has its own named test, including the case where rules chain (a heading followed by a character cue at a page bottom).

STOP AND ASK
Stop and ask me before:
- Two page break rules cannot both be satisfied for some input. Describe the input and ask; do not pick silently.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Targeted: `npx vitest run tests/core/layout`.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `notes/W-B.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## W-C · Sync logic

Model: **Opus (top tier)**. Runs in parallel with the other wave sessions.

````text
SESSION W-C · Sync logic

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `w-c-sync-logic`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Sync logic. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Three-way paragraph merge, the save scheduler, self-write detection, the stable-read rule, the snapshot policy, and recovery file naming, all as pure logic behind injected interfaces.
Criteria to close (12): US-097-AC1, US-097-AC2, US-097-AC3, US-097-AC4, US-097-AC5, US-097-AC6, US-097-AC7, US-097-AC8, US-097-AC9, US-097-AC10, US-097-AC11, US-097-AC12.
Out of scope: No real file access, no real timers, no UI, no Tauri.

FILE SCOPE
Creates:
- src/core/sync/**
- tests/core/sync/**
- notes/W-C.md
May edit:
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- package-lock.json
- src/core/model/**
- src/core/constants.ts
- CONTRACTS.md
- NOTES.md
- LEDGER.md
- any file not listed under Creates

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, STOP and tell me: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- Merge never loses text silently: every paragraph of ours and of theirs is in the result or in the conflict list (property test, fixed seed).
- No direct use of `setTimeout`, `Date`, or the file system. Only the injected clock and interfaces. A lint rule or test enforces it.
- All numbers come from `src/core/constants.ts`. If you type 1000 or 5000 as a literal in logic, stop.
- Merge output is deterministic and byte-exact for unchanged paragraphs, in LF and CRLF files.

STOP AND ASK
Stop and ask me before:
- A merge case the PRD does not define. Describe it and ask.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Targeted: `npx vitest run tests/core/sync`.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `notes/W-C.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## W-D · Native file access

Model: **Opus (top tier)**. Runs in parallel with the other wave sessions.

````text
SESSION W-D · Native file access

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `w-d-native-file-access`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Native file access. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Implement the bodies of the native file commands inside the `fileio` crate: path validation and grants, read, atomic write with retry, sibling files, snapshots folder operations, the watcher, and the forced-termination test.
Criteria to close (9): US-071-AC1, US-071-AC2, US-071-AC3, US-071-AC4, US-071-AC5, US-079-AC1, US-079-AC2, US-079-AC3, US-079-AC4.
Out of scope: No change to any command name or signature. No Tauri code. No settling or debouncing of watcher events (that is sync logic).

FILE SCOPE
Creates:
- src-tauri/crates/fileio/src/**
- src-tauri/crates/fileio/tests/**
- notes/W-D.md
May edit:
- src-tauri/crates/fileio/Cargo.toml (dev-dependencies only; list them)
- tests for your own criteria
- the handoff file named above
Must not touch:
- src-tauri/src/**
- src-tauri/tauri.conf.json
- src-tauri/capabilities/**
- package.json
- CONTRACTS.md
- NOTES.md
- LEDGER.md

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, STOP and tell me: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- A save writes a temporary file in the same folder, flushes it to disk, then replaces the target in one step. Never truncate or write the target in place. If you open the target for writing, stop.
- Every path is made canonical and checked against the grants before any read or write. Denial tests assert the refusal AND that nothing was read, created, or changed.
- Denial tests call the same command entry point the interface uses, not an internal helper.
- The forced-termination test uses a fixed random seed and a real child process.
- No Tauri dependency in this crate.

STOP AND ASK
Stop and ask me before:
- CONTRACTS.md is missing something you need, or a signature cannot be implemented as written.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- `cargo test -p fileio` here if cargo exists; always on the Linux, macOS, and Windows CI runners. Cite the run URL.
- CI cost: free. Expect 2 to 4 runs.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Denial and failure paths tested.
   Evidence: for every refusal or failure in scope, the test proving the refusal AND that nothing changed.
[ ] 7. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 8. Targeted tests green.
   Evidence: command and result summary.
[ ] 9. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 10. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 11. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 12. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 13. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 14. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 15. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 16. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/16. Session complete. PR: <link>` or `VERDICT: n/16. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `notes/W-D.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S3 · Core integration

Model: **Opus (top tier)**. Run alone.

````text
SESSION S3 · Core integration

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s3-core-integration`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Derived story data; Page layout (US-040, US-041 only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; notes/W-A.md; notes/W-B.md; notes/W-C.md; notes/W-D.md; notes/S2.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Join the wave's modules: the derive module, the fixture golden hashes (Fountain reader into layout), cross-module self-test checks, one serial `test:all` script, and one merged NOTES.md and regenerated LEDGER.md.
Criteria to close (10): US-096-AC1, US-096-AC2, US-096-AC3, US-096-AC4, US-096-AC5, US-096-AC6, US-096-AC7, US-096-AC8, US-040-AC4, US-041-AC4.
Out of scope: No editor, no UI, no file wiring.

FILE SCOPE
Creates:
- src/core/derive/**
- tests/core/derive/**
- tests/core/integration/**
- tests/golden/fixtures/**
- src/selftest/checks/core.ts
May edit:
- package.json (the `scripts` field only)
- NOTES.md
- LEDGER.md
- notes/** (delete after merging into NOTES.md)
- TESTING.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- src/core/fountain/**
- src/core/layout/**
- src/core/sync/**
- src-tauri/**
- dependencies in package.json

NON-NEGOTIABLES
- Scene numbering, lengths, statuses, and counts exist only in `src/core/derive`. The source-scan test must be shown failing once by planting a duplicate.
- Golden hashes are committed files. A hash is never updated to make a test pass without stating in the PR what changed in the layout and why.
- If a wave module has a defect, do not fix it here: write a failing test, report it, and stop.

STOP AND ASK
Stop and ask me before:
- Two wave modules disagree with CONTRACTS.md or with each other.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- `npm run test:all` once.
- The self-test checks run in CI on macOS and Windows. Cite the run URL.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S4 · Script editor

Model: **Opus (top tier)**. Run alone.

````text
SESSION S4 · Script editor

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s4-script-editor`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Script editor. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Main.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
The ProseMirror editor for the eight elements: schema, lossless mapping to and from the document model, Enter and Tab transitions from the data table, the element bar, status bar hints, upper-case rules, the automatic parenthetical, emphasis, undo and redo, copy and paste.
Criteria to close (25): US-020-AC1, US-020-AC2, US-020-AC3, US-020-AC4, US-021-AC1, US-021-AC2, US-021-AC3, US-021-AC4, US-022-AC1, US-022-AC2, US-023-AC1, US-023-AC2, US-023-AC3, US-023-AC4, US-024-AC1, US-024-AC2, US-024-AC3, US-026-AC1, US-026-AC2, US-026-AC3, US-027-AC1, US-027-AC2, US-028-AC1, US-028-AC2, US-028-AC3.
Out of scope: No file open or save, no autocomplete, no page breaks, no navigator, no Outline. US-027-AC3, AC4, and AC5 belong to S6 and S10.

FILE SCOPE
Creates:
- src/features/editor/**
- src/views/script/**
- src/commands/editor*.ts
- tests/features/editor/**
- tests/e2e/editor/**
May edit:
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**
- src/platform/**

NON-NEGOTIABLES
- Mapping between editor state and the document model is lossless. A block the writer did not edit keeps its `src`; editing a block removes its `src`. Test both.
- The transition table is a data file. No `if (type === ...)` chain decides transitions.
- Tab never inserts a tab character and never moves focus out of the editor.
- There is one undo history, exported for the Outline and for outside changes to use. If you create a second history, stop.
- An empty element is never written to the document model's output.
- Key handling is tested in Playwright WebKit and Chromium on the production build, not only in a simulated DOM.

STOP AND ASK
Stop and ask me before:
- A transition the table does not define.
- A ProseMirror limitation that forces a visible behaviour different from the PRD.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Targeted Vitest and Playwright runs for the editor folders.
- State plainly that appearance was not visually verified; list what a human should look at.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S5 · Opening, creating, saving

Model: **Opus (top tier)**. Run alone.

````text
SESSION S5 · Opening, creating, saving

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s5-opening-creating-saving`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Opening, creating, saving; Fountain file format (conventions only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
The start screen, new and open flows, recent files, switching scripts, autosave wired to the sync scheduler and the `fs` driver, save failure handling, the missing-file case, and the File notes panel.
Criteria to close (32): US-003-AC1, US-003-AC2, US-003-AC3, US-010-AC1, US-010-AC2, US-010-AC3, US-010-AC4, US-010-AC5, US-010-AC6, US-011-AC1, US-011-AC2, US-011-AC3, US-011-AC4, US-011-AC5, US-012-AC1, US-012-AC2, US-012-AC3, US-012-AC4, US-012-AC5, US-012-AC6, US-013-AC1, US-013-AC2, US-013-AC3, US-070-AC1, US-070-AC2, US-070-AC3, US-070-AC4, US-078-AC1, US-078-AC2, US-078-AC3, US-078-AC4, US-007-AC2.
Manual checks in this area (US-011-MC1, US-007-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No reaction to outside changes, no snapshots, no recovery file, no format guide (S6).

FILE SCOPE
Creates:
- src/features/files/**
- src/features/filenotes/**
- src/views/start/**
- src/features/templates/**
- src/settings/files.ts
- src/commands/file*.ts
- tests/features/files/**
- tests/e2e/files/**
May edit:
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**
- src/platform/**
- src/features/editor/** (read only)

NON-NEGOTIABLES
- Opening a script performs zero writes. The fake `fs` driver's write count is asserted to be 0 until the first edit.
- Saving happens only through the sync scheduler. If you call the write command from a component or an event handler, stop.
- No modal dialog. Failures are notices that include the path and the operating system's error text, and are logged.
- A failed save never loses the document: it stays open and editable, and the save retries.
- Closing or switching completes the pending save first. No "save changes?" prompt exists anywhere. The pending save is registered as a before-quit task in the lifecycle registry.
- Beat templates are data files in `src/features/templates`; the Story Spine is one file.

STOP AND ASK
Stop and ask me before:
- A flow needs a native capability missing from the `fs`, `dialog`, or `window` drivers.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- Every failure path has a test asserting the notice text and the log line.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Denial and failure paths tested.
   Evidence: for every refusal or failure in scope, the test proving the refusal AND that nothing changed.
[ ] 7. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 8. Targeted tests green.
   Evidence: command and result summary.
[ ] 9. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 10. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 11. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 12. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 13. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 14. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 15. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 16. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/16. Session complete. PR: <link>` or `VERDICT: n/16. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S6 · Outside changes

Model: **Opus (top tier)**. Run alone.

````text
SESSION S6 · Outside changes

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s6-outside-changes`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Outside changes; Fountain file format; Sync logic. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Apply file changes made outside the app to the open document with no prompt: watcher wiring, stable read, self-write detection, paragraph-level application in one transaction, merge with unsaved edits, the recovery file, snapshots, the re-check on window focus, and the format guide for AI tools.
Criteria to close (28): US-073-AC1, US-073-AC2, US-073-AC3, US-073-AC4, US-073-AC5, US-073-AC6, US-073-AC7, US-073-AC8, US-074-AC1, US-074-AC2, US-074-AC3, US-074-AC4, US-075-AC1, US-075-AC2, US-076-AC1, US-076-AC2, US-076-AC3, US-076-AC4, US-076-AC5, US-076-AC6, US-076-AC7, US-077-AC1, US-077-AC2, US-077-AC3, US-077-AC4, US-007-AC1, US-027-AC3, US-027-AC4.
Manual checks in this area (US-073-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No change to merge rules or the scheduler (they are in `src/core/sync`). No UI beyond notices and two menu commands.

FILE SCOPE
Creates:
- src/features/outside/**
- src/commands/outside*.ts
- src/assets/PAGE-ONE-FORMAT.md
- tests/features/outside/**
- tests/e2e/outside/**
May edit:
- src/features/files/** (connection points only; list each change)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**
- src/platform/**

NON-NEGOTIABLES
- An outside change is applied as paragraph-level edits in ONE editor transaction. Never replace the whole document. A test asserts that unchanged blocks keep their identity and that the cursor's block is preserved.
- The snapshot of the previous content is written before the document changes. The fake `fs` call log asserts the order.
- When there is a conflict, the recovery file is written before the document changes.
- The app never reacts to its own save.
- No prompt, no modal, no button the writer must press. If the design seems to need one, stop.
- The format guide's example file is read by the real reader in a test and must produce zero file notes.

STOP AND ASK
Stop and ask me before:
- A case where neither side can be kept without a prompt.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- All timing through the fake clock.
- The watcher itself is proven by W-D's native tests; here the `fs` driver is the fake.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Denial and failure paths tested.
   Evidence: for every refusal or failure in scope, the test proving the refusal AND that nothing changed.
[ ] 7. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 8. Targeted tests green.
   Evidence: command and result summary.
[ ] 9. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 10. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 11. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 12. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 13. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 14. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 15. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 16. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/16. Session complete. PR: <link>` or `VERDICT: n/16. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S7 · Pages in the editor

Model: **Sonnet (mid tier)**. Run alone.

````text
SESSION S7 · Pages in the editor

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s7-pages-in-the-editor`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Pages in the editor; Page layout (tables and rules only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Main.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Show page breaks and page numbers in the editor from the layout engine, page counts in the status bar, the paper size setting, and zoom.
Criteria to close (9): US-042-AC1, US-042-AC2, US-042-AC3, US-043-AC1, US-043-AC2, US-043-AC3, US-030-AC1, US-030-AC2, US-030-AC3.
Manual checks in this area (US-042-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No change to the layout engine. No PDF.

FILE SCOPE
Creates:
- src/features/pages/**
- src/settings/paper.ts
- src/settings/zoom.ts
- src/commands/pages*.ts
- tests/features/pages/**
- tests/e2e/pages/**
May edit:
- src/views/script/** (status bar and page frame only; list each change)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- Page breaks are decorations. They are never nodes in the document and can never be selected, deleted, or typed into.
- Zoom is a visual scale only. It never reaches the layout engine.
- Page 1 shows no page number. (The mockup shows one; the PRD wins.)
- Re-layout uses the incremental path from the edited block.

STOP AND ASK
Stop and ask me before:
- Decorations cannot show a split dialog's `(MORE)` and `(CONT'D)` lines without altering the document.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S8 · Autocomplete, find, navigator

Model: **Sonnet (mid tier)**. Run alone.

````text
SESSION S8 · Autocomplete, find, navigator

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s8-autocomplete-find-navigator`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Autocomplete, find, navigator; Derived story data. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Main.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Autocomplete for Character, Scene Heading, Shot, and Transition; find with next and previous; the scene navigator grouped by beat.
Criteria to close (14): US-025-AC1, US-025-AC2, US-025-AC3, US-025-AC4, US-025-AC5, US-025-AC6, US-025-AC7, US-029-AC1, US-029-AC2, US-029-AC3, US-031-AC1, US-031-AC2, US-031-AC3, US-031-AC4.
Out of scope: No replace. No Outline view.

FILE SCOPE
Creates:
- src/features/autocomplete/**
- src/features/find/**
- src/features/navigator/**
- src/commands/find*.ts
- tests/features/autocomplete/**
- tests/features/find/**
- tests/features/navigator/**
- tests/e2e/navigate/**
May edit:
- src/views/script/** (mount points only; list each change)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- Suggestions and the navigator read from the document through `src/core/derive`. No second store of names or scenes.
- A partly typed name is never offered as a known name.
- Enter or Tab on an open list accepts the suggestion and does not also run the element transition twice.
- Esc closes the list first.

STOP AND ASK
Stop and ask me before:
- Autocomplete and Tab transitions conflict in a way the PRD does not settle.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S9 · Outline: beats and cards

Model: **Sonnet (mid tier)**. Run alone.

````text
SESSION S9 · Outline: beats and cards

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s9-outline`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Outline: beats and cards; Derived story data; Fountain file format (conventions only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Cards.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
The Outline view: beat rows with status, scene cards with summaries, add, rename, describe, reorder, and delete beats, beat templates, "Write this beat", the Unassigned row, and the empty-beat count.
Criteria to close (21): US-050-AC1, US-050-AC2, US-050-AC3, US-050-AC4, US-051-AC1, US-051-AC2, US-051-AC3, US-051-AC4, US-051-AC5, US-052-AC1, US-052-AC2, US-052-AC3, US-053-AC1, US-053-AC2, US-053-AC3, US-054-AC1, US-054-AC2, US-054-AC3, US-056-AC1, US-056-AC2, US-056-AC3.
Out of scope: No moving of scene cards, no story shape strip, no storylines, no act breaks (S10). Render cards without a storyline label for now.

FILE SCOPE
Creates:
- src/views/outline/**
- src/features/outline/**
- src/commands/outline*.ts
- tests/features/outline/**
- tests/e2e/outline/**
May edit:
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**
- src/features/editor/** (read only)

NON-NEGOTIABLES
- The Outline edits the same document through the same undo history as the Script view. It holds no copy of scenes or beats. If you create outline state that duplicates the document, stop.
- Deleting a beat never deletes a scene.
- Done is available only on a beat with at least one scene.
- Every count and status comes from `src/core/derive`.
- Beat templates already exist in `src/features/templates` (built in S5). Use them; do not create a second copy.

STOP AND ASK
Stop and ask me before:
- Reordering a beat needs a document operation the editor does not expose.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S10 · Outline: moves, shape, storylines, acts

Model: **Opus (top tier)**. Run alone.

````text
SESSION S10 · Outline: moves, shape, storylines, acts

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s10-outline`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Outline: moves, shape, storylines, acts; Derived story data. Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Cards.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Moving scenes by drag and by a keyboard menu, the story shape strip, storylines, optional act breaks, and undo for every Outline action.
Criteria to close (21): US-055-AC1, US-055-AC2, US-055-AC3, US-055-AC4, US-055-AC5, US-057-AC1, US-057-AC2, US-057-AC3, US-057-AC4, US-058-AC1, US-058-AC2, US-058-AC3, US-058-AC4, US-058-AC5, US-058-AC6, US-059-AC1, US-059-AC2, US-059-AC3, US-059-AC4, US-059-AC5, US-027-AC5.
Out of scope: No change to beat rows or cards beyond adding the storyline label and the Move menu.

FILE SCOPE
Creates:
- src/features/outline-moves/**
- src/features/storylines/**
- src/features/acts/**
- src/features/storyshape/**
- tests/features/outline-moves/**
- tests/features/storylines/**
- tests/features/acts/**
- tests/features/storyshape/**
- tests/e2e/outline-moves/**
May edit:
- src/views/outline/** and src/features/outline/** (mount points only; list each change)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- A move is one transaction and one undo step.
- Moved blocks keep their `src`: after a move, the saved file is the same paragraphs in a new order, byte for byte. A test asserts it.
- Everything drag can do, the keyboard Move menu can do, with the same result.
- Colour never carries meaning alone: every storyline colour is shown with its name.
- Nothing requires acts, and nothing assumes three.

STOP AND ASK
Stop and ask me before:
- A move that would split a speech or leave text orphaned.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S11 · Title page, scratchpad, focus mode, themes

Model: **Sonnet (mid tier)**. Run alone.

````text
SESSION S11 · Title page, scratchpad, focus mode, themes

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s11-title-page-scratchpad-focus`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Title page, scratchpad, focus, themes; Fountain file format (conventions only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md; design/Title.dc.html; design/Focus.dc.html. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
The Title Page view with live preview, the scratchpad panel, focus mode, and light, dark, and match-system themes.
Criteria to close (17): US-060-AC1, US-060-AC2, US-060-AC3, US-060-AC4, US-060-AC5, US-061-AC1, US-061-AC2, US-061-AC3, US-062-AC1, US-062-AC2, US-062-AC3, US-062-AC4, US-063-AC1, US-063-AC2, US-063-AC3, US-064-AC1, US-064-AC2.
Manual checks in this area (US-063-MC1, US-064-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No PDF title page (S12).

FILE SCOPE
Creates:
- src/views/titlepage/**
- src/features/scratchpad/**
- src/features/focus/**
- src/features/theme/**
- src/settings/theme.ts
- src/commands/focus*.ts
- tests/features/scratchpad/**
- tests/features/focus/**
- tests/features/theme/**
- tests/e2e/titlepage/**
May edit:
- src/views/script/** (mount points only; list each change)
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- Focus mode is never stored. The app always starts in its normal view.
- Esc closes an open autocomplete list first; only the next Esc exits focus mode.
- Full screen goes through the `window` driver only.
- Theme colours come from the tokens in DESIGN.md. Contrast is computed from the tokens in a test.
- Scratchpad text never reaches the layout or any export.

STOP AND ASK
Stop and ask me before:
- A token pair in DESIGN.md fails the contrast criterion. Report it; do not pick a new colour silently.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- State plainly that appearance was not visually verified.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S12 · Export

Model: **Sonnet (mid tier)**. Run alone.

````text
SESSION S12 · Export

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s12-export`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Export; Page layout (tables and rules only); Title page, scratchpad, focus, themes (criteria US-064-AC3 and US-061-AC4 only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Export PDF from the layout engine's output with pdf-lib and embedded fonts, the optional title page, and formatted plain text export.
Criteria to close (13): US-080-AC1, US-080-AC2, US-080-AC3, US-080-AC4, US-080-AC5, US-080-AC6, US-080-AC7, US-080-AC8, US-081-AC1, US-081-AC2, US-081-AC3, US-064-AC3, US-061-AC4.
Manual checks in this area (US-080-MC1) are the owner's. Do not write tests for them and do not claim them. List them in the PR under "Pending owner".
Out of scope: No printing. No change to the layout engine.

FILE SCOPE
Creates:
- src/features/export/**
- src/commands/export*.ts
- src/selftest/checks/export.ts
- tests/features/export/**
- tests/e2e/export/**
May edit:
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- The PDF is drawn from the layout engine's pages. There is no second line-breaking or page-breaking code. If you compute a wrap or a break here, stop.
- Export works on a snapshot of the document taken when export starts.
- A failed export leaves no partial file: write through the atomic write command.
- Fonts are the bundled Courier Prime files. The PDF is black on white in every theme.
- Tests read the PDF back and compare page count and each page's first line with the layout.

STOP AND ASK
Stop and ask me before:
- pdf-lib cannot express something the layout requires.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- The export self-test check runs in CI on macOS and Windows. Cite the run URL.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## S13 · Window, keyboard, and audit

Model: **Opus (top tier)**. Run alone.

````text
SESSION S13 · Window, keyboard, and audit

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `s13-window-keyboard-and-audit`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Window and keyboard; Foundation services (US-094 only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md; DESIGN.md. If a file named here is missing, STOP and tell me. Do not invent it.
2. PLAN. Before any code, write a short plan: criteria in order, files to create, the tests per criterion. Show me and wait for my OK.
3. CODE, test first, after my OK. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Window size rules, keyboard reachability of every control, the shortcut list, and an audit of every screen against the standing rules.
Criteria to close (7): US-091-AC1, US-091-AC2, US-091-AC3, US-091-AC4, US-092-AC1, US-092-AC2, US-092-AC3.
Out of scope: The audit is report-only for anything outside US-091 and US-092: list findings in NOTES.md for the QA punch list; do not fix them here.

FILE SCOPE
Creates:
- src/features/window/**
- src/features/shortcuts/**
- tests/features/window/**
- tests/features/shortcuts/**
- tests/e2e/layout/**
- tests/e2e/keyboard/**
May edit:
- Any view file, only to fix a US-091 or US-092 criterion; list each change with the criterion ID
- NOTES.md
- tests for your own criteria
- the handoff file named above
Must not touch:
- package.json
- src/core/**
- src-tauri/**

NON-NEGOTIABLES
- Every screen is tested at 1024×640, 1440×900, and 2560×1440.
- The shortcut list is generated from the commands registry, never typed by hand.
- Audit list, reported per screen: no modal dialogs; failures use notices and the log; text contrast; colour never alone; every control reachable by keyboard; focus visible.
- If the same defect appears on several screens, fix it in the shared component, once.

STOP AND ASK
Stop and ask me before:
- A fix would change behaviour defined by another section's criteria.
- Adding or upgrading any dependency.
- Changing anything in PRD.md, CONTRACTS.md (unless listed under May edit), or another session’s files.
Do not guess on these.

SANDBOX
You run in a cloud Linux sandbox with no screen. You cannot build or launch the desktop app here.
- Vitest runs here. Use it while iterating.
- Try `npx playwright install webkit chromium` and `cargo --version` once each. If either is unavailable, do not work around it and do not install system packages: push your branch, let CI run, read results with `gh run list` and `gh run view <id> --log-failed`, and cite the CI run URL as evidence.
- A gate item you could not run yourself is reported as "verified in CI: <run URL>" or "pending CI". Never PASS on assumption.

VERIFICATION
Run targeted tests while iterating. Run the full suite and the production build ONCE, immediately before the gate. Use short test output (dot reporter); do not paste full logs.
- `npm run test:all` once.
- State plainly which checks were structural and which were run in a browser engine.

COMPLETION GATE
You are NOT done when the code works. You are done when every item below is checked and you have reported the evidence for each. Work through the list in order at the end. For each item report PASS with the evidence, or FAIL with what is missing. Do not summarise: report item by item.

If ANY item fails: you are not done. Say so plainly, state which items failed, and stop. Do not open the pull request. Do not describe the session as complete. A session that stops at 12 of 15 with an honest list is a good outcome; a session that claims every item without evidence is a failure, however good the code.

Never mark an item PASS because it is probably fine, because it worked earlier, or because it is out of scope. "Out of scope" is a FAIL with a reason.

[ ] 1. Every criterion in scope implemented.
   Evidence: each criterion ID and the files implementing it.
[ ] 2. Every criterion in scope has a test naming its ID.
   Evidence: criterion ID, test name, file:line, for every criterion.
[ ] 3. Test first.
   Evidence: for every criterion, the failing run summary line captured BEFORE the implementation existed.
[ ] 4. Coverage checksum run.
   Evidence: paste the full output of `python3 scripts/coverage_check.py PRD.md tests src src-tauri`. Any uncovered criterion in this session's scope FAILS this item. Uncovered criteria outside this scope are expected; say so and move on.
[ ] 5. Every test asserts the criterion's actual requirement.
   Evidence: for each test, one line stating what it asserts. A proxy for behaviour you could not observe is reported as a proxy and this item stays FAIL.
[ ] 6. Non-negotiables held.
   Evidence: for each non-negotiable in this brief, how the code satisfies it and where. If one was violated and repaired, say so.
[ ] 7. Targeted tests green.
   Evidence: command and result summary.
[ ] 8. Full suite green, run ONCE, now.
   Evidence: command and result, or the CI run URL.
[ ] 9. Typecheck, lint, and production build clean.
   Evidence: commands and results.
[ ] 10. The runner saw every new test file.
   Evidence: test file count reported by the runner against the count on disk.
[ ] 11. Nothing outside this session's file scope was modified.
   Evidence: every file created or changed. Any file outside the scope FAILS this item: report it, do not revert silently, and do not grant yourself the exception.
[ ] 12. No dependency or new browser or operating system API was added.
   Evidence: `git diff --stat` for the manifests is empty. If a new API was needed, the target-engine check for it was added first and shown red.
[ ] 13. No unrequested scope.
   Evidence: any change not traceable to a criterion in scope, named and justified, or removed.
[ ] 14. Criteria in scope NOT closed.
   Evidence: name each and why. An empty list is a valid answer. A silently dropped criterion is the worst outcome of a session.
[ ] 15. Deviations from the PRD.
   Evidence: anything built differently than specified, and why. An empty list is valid.

REPORT FORMAT
Your final message is the gate, item by item, then one line: `VERDICT: n/15. Session complete. PR: <link>` or `VERDICT: n/15. NOT DONE. Failed: <items>. No PR opened.` Then write a handoff of at most 20 lines to `NOTES.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
````

## Review prompt (after every pull request)

Model: **Opus (top tier)**, fresh session. Replace `<NUMBER>` with the pull request number.

````text
Review pull request #<NUMBER> against the PRD. You did not write this code. Do not fix anything. Do not merge.

1. Read CLAUDE.md, TESTING.md, the pull request description, and the full diff (`git fetch origin pull/<NUMBER>/head` then `git diff origin/main...FETCH_HEAD`). In PRD.md read only the sections that hold the criteria the pull request claims to close.
2. For each criterion the pull request claims to close: confirm from the DIFF that it is implemented, and that the named test asserts what the criterion says. A test that passes for the wrong reason is a failure. Check what it asserts, not that it is green.
3. Run `python3 scripts/coverage_check.py PRD.md tests src src-tauri` and compare its output with the pull request's "Criteria closed" table. Any difference is a blocking finding.
4. Check the criteria the pull request says it did NOT close: genuinely out of scope, or silently dropped?
5. Check the diff for work that belongs to no criterion, for files outside the session's file scope, and for any change to package.json, the lockfile, or CONTRACTS.md that the brief did not allow.
6. Check the CI result for the pull request's latest commit (`gh api repos/mdalfianahmad/page-one/commits/<its SHA>/check-runs`). A red or missing check is a blocking finding.
7. Check the architecture rules in CLAUDE.md against the diff.

Report three lists: BLOCKING findings, NON-BLOCKING findings, and criteria whose evidence was a proxy. End with one line: `VERDICT: merge` or `VERDICT: do not merge`.
````

## Follow-up template (when a session ends NOT DONE)

Fresh session, same model as the original. Fill in the angle-bracket parts from the gate report and your decisions.

````text
FOLLOW-UP for session <ID>

DO NOT RELITIGATE (decisions already made by the owner)
- Accepted as is: <items>
- Must be fixed: <items, each with its criterion ID>
- Was a defect in the brief or PRD, already corrected: <items>

SCOPE
Exactly the "must be fixed" items above, on the existing branch <branch>. Nothing else.

Then work the same COMPLETION GATE as the original brief for these criteria only, and update the pull request description.
````
