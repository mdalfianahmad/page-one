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
- Follow-up 2 (review of def4879, folder-rename route): tests/appdata_confinement.rs written first, each run alone against def4879: rename-into-native `expected a refusal, got ()`; reserved names `read Settings "native"` not refused; folder test listing changed; symlink test `expected a refusal, got Some("SECRET")`; native-symlink test `the outside path reached the native recent list`; Linux layout test `log ... is inside settings`. All 7 green after the fix.

## Gate
First run (before PR #10): 14/16, failed 1 and 5 over US-071-AC3. After PR #10 narrowed W-D to the native half of US-071-AC3, the gate was re-run on the branch merged with origin/main: 16/16. The full item-by-item gate is in the pull request description.

## Handoff
- `fileio` holds the native bodies: grants and canonical path checks, read, atomic temp-then-rename save (single-flight per path, Windows replace retry), siblings, snapshots, app data, recent list, polling watcher (raw events, no settling), folder resolution.
- US-071-AC3: native half closed here (OS error text + path, file unchanged, later retry succeeds; tests/saving.rs:57,83). S5 owns the notice, keeping the document editable, and the 10 s retry.
- Folders (no env values): macOS `$HOME/Library/Application Support/com.mdalfianahmad.pageone` (+`/snapshots`), `$HOME/Library/Logs/com.mdalfianahmad.pageone`; Windows `%APPDATA%\com.mdalfianahmad.pageone` (+`\snapshots`), `%LOCALAPPDATA%\com.mdalfianahmad.pageone\logs`. fileio resolves them itself from HOME / APPDATA / LOCALAPPDATA; commands.rs unchanged.
- Later sessions call `fileio::grant_script(path)` from the dialog, file-drop, and launch-argument code to grant a script and add it to the native recent list `native/recent-scripts.txt` in the settings folder, which `appdata_*` cannot reach (not wired yet).
- `appdata_*` acts only on regular files directly in its area folder: folders and symlinks are refused (`invalid_name`), and the app's folder names (`native`, `snapshots`, `logs`, `log`, plus any app folder the layout puts inside the area) are refused in any letter case, as source and target. Names ending in `.` are refused (Windows drops the dot). The recent list is honoured only from a real `native` folder and a regular file; a symlink grants nothing.
- Decision: the Linux (dev/CI only) log folder moved out of the settings folder to `$XDG_STATE_HOME/<id>/logs` (default `~/.local/state`), so no layout nests one app-data area in the other. macOS and Windows paths unchanged; docs/INSTALL.md unchanged (it lists only those).
- Not verified on macOS or Windows locally (CI on the PR covers cargo there) and not in the built app.
