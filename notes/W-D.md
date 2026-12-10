# W-D · Native file access — handoff

## Plan (written before code)
Criteria in order: US-079-AC1, US-079-AC2 (grants and refusals), US-071-AC1 (atomic save), US-071-AC3 (save failure), US-071-AC4 (single-flight saves), US-071-AC5 (Windows replace retry), US-071-AC2 (forced termination), US-079-AC3 (capabilities), US-079-AC4 (CSP), US-004-AC3 and US-005-AC1 (folders).
Files: `src-tauri/crates/fileio/src/{lib,folders,access,atomic,watch,snapshots,appdata,recent,sha256}.rs`; tests in `src-tauri/crates/fileio/tests/{common/mod,access,saving,forced_termination,config,folders,watcher,snapshots}.rs`; `docs/INSTALL.md` section `## Folders`.
Tests per criterion: access.rs (AC1 allowed set, AC2 refusals incl. `..` and symlink, before/after reads); saving.rs (AC1 temp-then-replace, AC3 read-only refusal with OS text and path, AC4 overlapping saves coalesce, AC5 Windows sharing-violation retry); forced_termination.rs (AC2, seed fixed, real child process, 200 kills); config.rs (AC3, AC4); folders.rs (US-004-AC3, US-005-AC1).
No new dependency: SHA-256, the PRNG and the polling watcher are written with std only.

## Test-first record (cargo test -p fileio, against stubs returning not_implemented)
- access.rs (US-079-AC1, AC2): `test result: FAILED. 0 passed; 2 failed`
- saving.rs (US-071-AC1, AC3 x2, AC4 x2, AC5): `test result: FAILED. 0 passed; 6 failed`
- forced_termination.rs (US-071-AC2): `test result: FAILED. 1 passed; 1 failed` (the pass is the child-mode helper, a no-op without its env var)
- folders.rs (US-004-AC3, US-005-AC1): `test result: FAILED. 1 passed; 2 failed` (the pass is the identifier check)
- config.rs (US-079-AC3, AC4): green on main because S1 already set the config; shown red against a temporarily broken config (`fs:default` added, a remote script-src added; reverted, not committed): `test result: FAILED. 0 passed; 2 failed`
- US-071-AC5 Windows real-lock test is `cfg(windows)`: not run here.

## Gate (VERDICT 14/16, NOT DONE, failed: 1, 5; no PR opened)
1. FAIL. Native bodies for all 11 criteria are in `src-tauri/crates/fileio/src/{access,atomic,folders,appdata,recent,snapshots,sha256,state,watch}.rs`, `docs/INSTALL.md` `## Folders`. US-071-AC3 is only half implemented: the native save returns `permission`/`disk_full` with the OS error text and the path, leaves the file and folder unchanged, and a later retry succeeds. The notice and the 10-second retry timer are app code (`src/`), outside this brief's file scope; no session's brief lists them (S5's US-078-AC4 only refers to them).
2. PASS. US-079-AC1 tests/access.rs:15; US-079-AC2 tests/access.rs:60; US-079-AC3 tests/config.rs:9; US-079-AC4 tests/config.rs:49; US-071-AC1 tests/saving.rs:18; US-071-AC2 tests/forced_termination.rs:52; US-071-AC3 tests/saving.rs:57,83; US-071-AC4 tests/saving.rs:93,131; US-071-AC5 tests/saving.rs:157,182; US-004-AC3 tests/folders.rs:36; US-005-AC1 tests/folders.rs:72 (paths under src-tauri/crates/fileio).
3. PASS. See test-first record above.
4. PASS for scope: every one of the 11 criteria is covered (86/283 covered overall; the 197 uncovered belong to later sessions).
5. FAIL. US-071-AC3's test is a proxy for the notice and the 10 s retry (asserts only the native error shape, no change, retry possible). All other tests assert the criterion: AC1 temp file in the same folder holds the new text while the target is unchanged, then a new inode replaces it; AC2 200 SIGKILL/TerminateProcess kills of a real child (seed 0x0071_0002_5EED) leave a byte-identical complete version; AC4 a held save plus 5 changes gives max 1 in flight and exactly 2 replaces ending with the latest text; AC5 3 injected busy replaces are retried >= 50 ms apart, 6 give `busy` after 1+5 attempts, plus a real no-share lock on Windows; US-079 refusals and config as named; folders: snapshots not inside `/Applications/Page One.app` or `%LOCALAPPDATA%\Page One` / `...\Programs\Page One`, INSTALL.md paths equal `resolve_folders`.
6. PASS. US-079-AC2 compares full folder listings and bytes before and after every refusal (ungranted, `..`, missing, relative, symlink out, bad sibling and app-data names); US-071-AC3 and AC5 compare the folder listing before and after the failed save.
7. PASS. Temp `.<name>.page-one-tmp` + `sync_all` + `rename` (atomic.rs `save_inner`); the target is never opened for writing. `access::canonical` rejects relative and `..` paths, canonicalises, then checks grants before any IO. Denial tests call `fileio::read` etc., the functions commands.rs calls. Fixed seed, real child process (current test binary re-run in child mode). Cargo.toml unchanged, no Tauri.
8. PASS. `cargo test -p fileio`: 9 targets, 22 tests passed (forced termination 8.3 s).
9. PASS (Linux): `npm test` 35 files / 189 tests passed; `cargo test -p fileio` green. macOS and Windows cargo runs: pending CI (CI runs only on a pull request).
10. PASS. `npm run typecheck`, `npm run lint`, `npm run build` exit 0; `cargo clippy -p fileio --tests` no warnings.
11. PASS. 8 new test files + common/mod.rs on disk; cargo ran 8 integration targets + the lib unit target.
12. PASS. Changed: docs/INSTALL.md (`## Folders` only), notes/W-D.md, src-tauri/crates/fileio/src/** and tests/**. commands.rs not changed (fileio resolves the folders itself on first use).
13. PASS. `git diff --stat origin/main` for package.json, lockfiles, Cargo.toml files: empty. SHA-256, PRNG and watcher use std only.
14. PASS. Extra: watcher and snapshot tests (in scope by SCOPE, no criterion), removal of S1's obsolete not_implemented skeleton test.
15. US-071-AC3: notice and 10 s retry not closed (outside file scope). Everything else closed.
16. Deviations: busy-retry also applies to EBUSY/ETXTBSY on macOS/Linux (harmless; Windows behaviour as specified). fileio_* accepts fewer paths than US-079-AC1 allows (no direct paths into app folders; they are reached through appdata_* and snapshot commands). Granting from dialog, file drop, and launch argument is exposed as `fileio::grant_script` but not wired (dialog commands are still not_implemented; launch wiring is in src-tauri/src/lib.rs, outside scope).

## Handoff
- Branch `w-d-native-file-access` (3 commits) holds the full native module; all Linux checks green.
- Decision needed: accept US-071-AC3 as closed at the native boundary and move the notice + SAVE_RETRY_MS retry to the saving session (S5), or widen W-D's file scope.
- Folders (no env values): macOS `$HOME/Library/Application Support/com.mdalfianahmad.pageone` (+`/snapshots`), `$HOME/Library/Logs/com.mdalfianahmad.pageone`; Windows `%APPDATA%\com.mdalfianahmad.pageone` (+`\snapshots`), `%LOCALAPPDATA%\com.mdalfianahmad.pageone\logs`.
- Later sessions call `fileio::grant_script(path)` from the dialog, drop, and launch-argument code to grant a script and add it to the recent list (`recent-scripts.txt` in the settings folder).
- Saves to one path are single-flight natively; the TS scheduler stays single-flight too.
- Not verified on macOS or Windows (no CI run without a PR) and not in the built app.
