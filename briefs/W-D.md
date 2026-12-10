SESSION W-D · Native file access

WORKFLOW
0. PREFLIGHT. Run `git fetch origin` and confirm your branch starts from the current `origin/main` (`git log -1 origin/main`). Work on a new branch named `w-d-native-file-access`. Never commit to main.
1. READ. CLAUDE.md. In PRD.md read ONLY these sections: Shared contracts; Native file access; Distribution and updates (criteria US-004-AC3 and US-005-AC1 only). Do not read the whole file. Also read: CONTRACTS.md; TESTING.md. If a file named here is missing, return BLOCKED naming the file. Do not invent it.
2. PLAN. Before any code, write a short plan (criteria in order, files to create, the tests per criterion) at the top of your handoff notes. Nobody approves it. Do not wait. Proceed.
3. CODE, test first. For each criterion: write the test with the criterion ID in its name, run it, record the failing summary line, then write the code until it passes. One commit per story, with the story ID in the message.
4. SELF-REVIEW. Re-read the full diff against the non-negotiables and every criterion in scope. Fix what you find.
5. COMPLETION GATE. Work the gate item by item with evidence. If any item fails, stop and report. Do not open the pull request.
6. PULL REQUEST, only if the gate passed in full. Push the branch and open a pull request (if `gh pr create` is unavailable in this sandbox, use the REST route: `gh api repos/mdalfianahmad/page-one/pulls`) whose description contains: the gate report; a table "Criteria closed" (ID, test file:line); a table "Criteria in scope but not closed"; "Pending owner" manual checks; "Deviations". Do NOT merge.

STACK (locked, do not relitigate)
See CLAUDE.md.

SCOPE
Implement the bodies of the native file commands inside the `fileio` crate: path validation and grants, read, atomic write with retry, sibling files, snapshots folder operations, the watcher, the forced-termination test, and where the settings, snapshots, and log folders live.
Criteria to close (11): US-071-AC1, US-071-AC2, US-071-AC3, US-071-AC4, US-071-AC5, US-079-AC1, US-079-AC2, US-079-AC3, US-079-AC4, US-004-AC3, US-005-AC1.
Folders (US-004-AC3, US-005-AC1): one function in `fileio` resolves the settings, snapshots, and log folders per platform (macOS, Windows) from the user's home and environment, in the per-user data area, never inside the app bundle or install folder (macOS `/Applications/Page One.app`; Windows NSIS current-user install folder). Pick standard per-user locations named by the identifier in `src-tauri/tauri.conf.json`, record the choice in the pull request. Tests: the snapshots path is not inside the install path on either platform; the paths in `docs/INSTALL.md` section `## Folders` equal the paths that function resolves.
US-071-AC3 (native half only): the write returns an error carrying the operating system's error text and the path, leaves the file unchanged, and a later retry succeeds. Test that at the `fileio` layer. The notice, keeping the document editable, and the 10-second retry belong to S5. In the pull request, list US-071-AC3 under "Criteria closed" as "native half; app half in S5".
Out of scope: The save-failure notice and the 10-second retry loop (S5). No change to any command name or signature. No Tauri code in the crate; the only Tauri-side change is the commands.rs folder wiring above. No settling or debouncing of watcher events (that is sync logic).

FILE SCOPE
Creates:
- src-tauri/crates/fileio/src/**
- the `## Folders` section of docs/INSTALL.md (replace S2's placeholder line; edit nothing else in that file)
- src-tauri/crates/fileio/tests/**
- notes/W-D.md
May edit:
- src-tauri/crates/fileio/Cargo.toml (dev-dependencies only; list them)
- src-tauri/src/commands.rs (only to pass the resolved folders into `fileio`; no command name or signature change)
- tests for your own criteria
- the handoff file named above
Must not touch:
- src-tauri/src/** (except commands.rs as above)
- src-tauri/tauri.conf.json
- src-tauri/capabilities/**
- package.json
- CONTRACTS.md
- NOTES.md
- LEDGER.md

PARALLEL CONSTRAINTS
You are one of several sessions running at the same time on separate branches.
- Create ONLY the files listed under Creates. Read but never edit anything else.
- Do NOT edit package.json, the lockfile, CONTRACTS.md, NOTES.md, LEDGER.md, or any shared list. If you believe you must, return BLOCKED: the plan is wrong.
- Your handoff notes go in your own notes file, not NOTES.md.
- Assume main is final for everything you read.

NON-NEGOTIABLES
- A save writes a temporary file in the same folder, flushes it to disk, then replaces the target in one step. Never truncate or write the target in place. If you open the target for writing, stop.
- Every path is made canonical and checked against the grants before any read or write. Denial tests assert the refusal AND that nothing was read, created, or changed.
- Denial tests call the same command entry point the interface uses, not an internal helper.
- The forced-termination test uses a fixed random seed and a real child process.
- No Tauri dependency in this crate.

DECIDE OR BLOCK
Nobody is available to answer questions. If one of these cases comes up, decide it yourself from PRD.md, CONTRACTS.md, and CLAUDE.md, take the more conservative option, and record the case and your decision in the pull request under "Decisions made without the owner":
- CONTRACTS.md is missing something you need, or a signature cannot be implemented as written.
Return BLOCKED, without opening a pull request, only for these:
- You would need to add or upgrade a dependency.
- You would need to change PRD.md, CONTRACTS.md (unless listed under May edit), or another session's files.
- You would need a real secret, a tag, a published release, or any action outside this repository.
- A non-negotiable in this brief cannot be met.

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
Write the gate, item by item, into the pull request description (or, if no pull request is opened, into your handoff notes). Your final message to whoever started you is at most 6 lines: one line `VERDICT: n/16. Session complete. PR: #<number>` or `VERDICT: n/16. NOT DONE. Failed: <items>. No PR opened.` or `BLOCKED: <reason>`, plus the branch name. No other text. Before that, write a handoff of at most 20 lines to `notes/W-D.md`: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values.
