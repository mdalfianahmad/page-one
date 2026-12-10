//! Native commands (CONTRACTS.md section 5). Names and argument keys are fixed there; the Tauri
//! drivers in `src/platform/tauri` are the only callers. Until W-D, the `fileio_*`, `appdata_*`,
//! `dialog_*`, and `shell_*` bodies return `not_implemented`.

use fileio::{AppDataArea, ErrorKind, FileError, FileEvent, FileStat, SnapshotEntry};
use serde::Serialize;
use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, State};

use crate::Launch;

type CmdResult<T> = Result<T, FileError>;

// ---- fileio_* ----------------------------------------------------------------------

#[tauri::command]
pub fn fileio_read(path: String) -> CmdResult<Response> {
    fileio::read(&path).map(Response::new)
}

#[tauri::command]
pub fn fileio_stat(path: String) -> CmdResult<Option<FileStat>> {
    fileio::stat(&path)
}

#[tauri::command]
pub fn fileio_write_atomic(path: String, text: String) -> CmdResult<()> {
    fileio::write_atomic(&path, &text)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchResult {
    watch_id: u32,
}

#[tauri::command]
pub fn fileio_watch(path: String, on_event: Channel<FileEvent>) -> CmdResult<WatchResult> {
    let sink: fileio::EventSink = Box::new(move |event| {
        let _ = on_event.send(event);
    });
    fileio::watch(&path, sink).map(|watch_id| WatchResult { watch_id })
}

#[tauri::command]
pub fn fileio_unwatch(watch_id: u32) -> CmdResult<()> {
    fileio::unwatch(watch_id)
}

#[tauri::command]
pub fn fileio_grant_recent(path: String) -> CmdResult<()> {
    fileio::grant_recent(&path)
}

#[tauri::command]
pub fn fileio_recent_list() -> CmdResult<Vec<String>> {
    fileio::recent_list()
}

#[tauri::command]
pub fn fileio_recent_remove(path: String) -> CmdResult<()> {
    fileio::recent_remove(&path)
}

#[tauri::command]
pub fn fileio_list_siblings(script_path: String) -> CmdResult<Vec<String>> {
    fileio::list_siblings(&script_path)
}

#[tauri::command]
pub fn fileio_write_sibling(script_path: String, name: String, text: String) -> CmdResult<String> {
    fileio::write_sibling(&script_path, &name, &text)
}

#[tauri::command]
pub fn fileio_snapshot_list(script_path: String) -> CmdResult<Vec<SnapshotEntry>> {
    fileio::snapshot_list(&script_path)
}

#[tauri::command]
pub fn fileio_snapshot_write(script_path: String, seq: u32, text: String) -> CmdResult<SnapshotEntry> {
    fileio::snapshot_write(&script_path, seq, &text)
}

#[tauri::command]
pub fn fileio_snapshot_remove(script_path: String, seq: u32) -> CmdResult<()> {
    fileio::snapshot_remove(&script_path, seq)
}

// ---- appdata_* ---------------------------------------------------------------------

#[tauri::command]
pub fn appdata_read(area: AppDataArea, name: String) -> CmdResult<Option<String>> {
    fileio::appdata_read(area, &name)
}

#[tauri::command]
pub fn appdata_write(area: AppDataArea, name: String, text: String) -> CmdResult<()> {
    fileio::appdata_write(area, &name, &text)
}

#[tauri::command]
pub fn appdata_append(area: AppDataArea, name: String, text: String) -> CmdResult<()> {
    fileio::appdata_append(area, &name, &text)
}

#[tauri::command]
pub fn appdata_size(area: AppDataArea, name: String) -> CmdResult<u64> {
    fileio::appdata_size(area, &name)
}

#[tauri::command]
pub fn appdata_rename(area: AppDataArea, from: String, to: String) -> CmdResult<()> {
    fileio::appdata_rename(area, &from, &to)
}

#[tauri::command]
pub fn appdata_remove(area: AppDataArea, name: String) -> CmdResult<()> {
    fileio::appdata_remove(area, &name)
}

// ---- dialog_* and shell_* (bodies: W-D and later sessions) -------------------------

#[tauri::command]
pub async fn dialog_open_script(app: AppHandle) -> CmdResult<Option<String>> {
    // The system open dialog, filtered to `.fountain`. `null` when cancelled; otherwise the chosen file
    // is granted for this run, put at the top of the recent list, and returned as its canonical path.
    // Async (and the app handle injected by Tauri) so the blocking dialog never runs on the main thread.
    use tauri_plugin_dialog::DialogExt;
    let Some(chosen) = app.dialog().file().add_filter("Fountain", &["fountain"]).blocking_pick_file() else {
        return Ok(None);
    };
    let chosen = chosen.into_path().map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), None))?;
    let Some(path) = chosen.to_str() else {
        return Err(FileError::new(ErrorKind::InvalidName, "the path is not valid Unicode", None));
    };
    fileio::grant_script(path).map(Some)
}

#[tauri::command]
pub async fn dialog_save_script(app: AppHandle, suggested_name: String) -> CmdResult<Option<String>> {
    // The system save dialog with `suggested_name`, filtered to `.fountain`. Its own replace confirmation
    // is the only one (US-010-AC5). `null` when cancelled; otherwise the chosen path is granted for this
    // run, put at the top of the recent list, and returned canonical. Nothing is written here.
    use tauri_plugin_dialog::DialogExt;
    let Some(chosen) = app.dialog().file().set_file_name(suggested_name).add_filter("Fountain", &["fountain"]).blocking_save_file() else {
        return Ok(None);
    };
    let chosen = chosen.into_path().map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), None))?;
    let Some(path) = chosen.to_str() else {
        return Err(FileError::new(ErrorKind::InvalidName, "the path is not valid Unicode", None));
    };
    fileio::grant_script(path).map(Some)
}

/// Where the export dialog starts (US-080-AC1): the script's folder and `<script stem>.<ext>`. Only `pdf`
/// and `txt` are exports.
fn export_start(script_path: &str, ext: &str) -> CmdResult<(std::path::PathBuf, String)> {
    if ext != "pdf" && ext != "txt" {
        return Err(FileError::new(ErrorKind::InvalidName, "not an export file type", None));
    }
    let p = std::path::Path::new(script_path);
    let (Some(dir), Some(stem)) = (p.parent(), p.file_stem()) else {
        return Err(FileError::new(ErrorKind::InvalidName, "not a script path", Some(script_path)));
    };
    Ok((dir.to_path_buf(), format!("{}.{ext}", stem.to_string_lossy())))
}

/// Grants the chosen export path for writing this run without changing the recent scripts list.
/// The fileio crate grants only through the recent list, so a path that was not in it is taken out again.
fn grant_export(path: &str) -> CmdResult<String> {
    let before = fileio::recent_list()?;
    if before.iter().any(|r| r == path) && fileio::grant_recent(path).is_ok() {
        return Ok(path.to_string());
    }
    let granted = fileio::grant_script(path)?;
    if !before.iter().any(|r| *r == granted) {
        fileio::recent_remove(&granted)?;
    }
    Ok(granted)
}

#[tauri::command]
pub async fn dialog_export(app: AppHandle, script_path: String, ext: String) -> CmdResult<Option<String>> {
    // The system save dialog for an export (US-080-AC1), only for a script granted this run. It opens in
    // the script's folder with `<stem>.<ext>`, filtered to `ext`; its own replace confirmation is the only
    // one. `null` when cancelled; otherwise the chosen path is granted for writing this run, left out of
    // the recent scripts, and returned canonical. Nothing is written here.
    use tauri_plugin_dialog::DialogExt;
    fileio::list_siblings(&script_path)?; // the grant check every fileio_* command makes; reads only
    let (dir, name) = export_start(&script_path, &ext)?;
    let label = if ext == "pdf" { "PDF" } else { "Plain text" };
    let Some(chosen) = app.dialog().file().set_directory(dir).set_file_name(name).add_filter(label, &[ext.as_str()]).blocking_save_file() else {
        return Ok(None);
    };
    let chosen = chosen.into_path().map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), None))?;
    let Some(path) = chosen.to_str() else {
        return Err(FileError::new(ErrorKind::InvalidName, "the path is not valid Unicode", None));
    };
    grant_export(path).map(Some)
}

#[tauri::command]
pub fn shell_open_folder(target: serde_json::Value) -> CmdResult<()> {
    // `FolderTarget` (CONTRACTS.md section 4). The folder is resolved here, never taken from the webview:
    // log and settings are the app folders; a script's folder and its snapshot folder (US-076-AC4, named
    // as in US-076-AC7) only for a script granted this run (US-079). A missing app folder is created, then
    // the folder is shown in the system file manager. Anything else is refused and nothing is opened.
    let invalid = || FileError::new(ErrorKind::InvalidName, "not a folder target", None);
    let area = target.get("area").and_then(|a| a.as_str()).ok_or_else(invalid)?;
    let script = || -> CmdResult<std::path::PathBuf> {
        let given = target.get("scriptPath").and_then(|p| p.as_str()).ok_or_else(invalid)?;
        fileio::snapshot_list(given)?; // the grant check every fileio_* command makes; reads only
        let p = std::path::Path::new(given);
        let resolved = match std::fs::canonicalize(p) {
            Ok(c) => c,
            Err(_) => match (p.parent().map(std::fs::canonicalize), p.file_name()) {
                (Some(Ok(dir)), Some(name)) => dir.join(name),
                _ => return Err(FileError::new(ErrorKind::NotFound, "the script's folder is gone", Some(given))),
            },
        };
        // As the path is shown to the webview: without the Windows `\\?\` prefix on drive paths.
        let shown = resolved.to_string_lossy();
        Ok(std::path::PathBuf::from(match shown.strip_prefix(r"\\?\") {
            Some(rest) if rest.as_bytes().get(1) == Some(&b':') => rest.to_string(),
            _ => shown.into_owned(),
        }))
    };
    // The same folders the fileio crate resolves for this platform (the app never overrides them).
    let platform = if cfg!(target_os = "macos") {
        fileio::Platform::MacOs
    } else if cfg!(windows) {
        fileio::Platform::Windows
    } else {
        fileio::Platform::Linux
    };
    let folders = || fileio::resolve_folders(platform, |k| std::env::var(k).ok());
    let dir = match area {
        "log" => std::path::PathBuf::from(folders()?.log),
        "settings" => std::path::PathBuf::from(folders()?.settings),
        "snapshots" => {
            let s = script()?;
            let name = s.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            let hash = fileio::sha256_hex(s.to_string_lossy().as_bytes());
            std::path::PathBuf::from(folders()?.snapshots).join(format!("{name}-{}", &hash[..8]))
        }
        "script" => script()?.parent().map(|d| d.to_path_buf()).ok_or_else(invalid)?,
        _ => return Err(invalid()),
    };
    let shown = dir.to_string_lossy().into_owned();
    std::fs::create_dir_all(&dir).map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), Some(&shown)))?;
    let opener = if cfg!(target_os = "macos") {
        "open"
    } else if cfg!(windows) {
        "explorer"
    } else {
        "xdg-open"
    };
    // Spawned, not awaited here (sync commands run on the main thread); a thread reaps it.
    let mut child = std::process::Command::new(opener)
        .arg(&dir)
        .spawn()
        .map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), Some(&shown)))?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[tauri::command]
pub fn shell_open_release_page(version: String) -> CmdResult<()> {
    // Opens only `https://github.com/mdalfianahmad/page-one/releases/tag/v<version>` (US-009-AC2) in the
    // default browser. `version` must be a plain version (`1.2.3`, optionally `-rc.1`), so nothing else
    // can reach the URL or the opener's command line.
    let (core, pre) = match version.split_once('-') {
        Some((c, p)) => (c, Some(p)),
        None => (version.as_str(), None),
    };
    let numeric = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let ident = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    let core_ok = core.split('.').count() == 3 && core.split('.').all(numeric);
    if !core_ok || !pre.map_or(true, |p| p.split('.').all(ident)) {
        return Err(FileError::new(ErrorKind::InvalidName, "not a version", None));
    }
    let url = format!("https://github.com/mdalfianahmad/page-one/releases/tag/v{version}");
    let opener = if cfg!(target_os = "macos") {
        "open"
    } else if cfg!(windows) {
        "explorer"
    } else {
        "xdg-open"
    };
    // Spawned, not awaited here (sync commands run on the main thread); a thread reaps it.
    let mut child = std::process::Command::new(opener)
        .arg(&url)
        .spawn()
        .map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), None))?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

// ---- app_* and selftest_* ----------------------------------------------------------

#[tauri::command]
pub fn app_launch_args(state: State<'_, Launch>) -> CmdResult<launch::LaunchArgs> {
    Ok(state.0.clone())
}

#[derive(Serialize)]
pub struct BuildInfo {
    fallback: bool,
    /// `macos`, `windows`, or `linux` (`std::env::consts::OS`), e.g. for line endings (US-081-AC3).
    os: &'static str,
}

/// `fallback` (US-009) is fixed at build time by the `PAGE_ONE_UPDATE_FALLBACK` variable ("1" = true).
#[tauri::command]
pub fn app_build_info() -> CmdResult<BuildInfo> {
    Ok(BuildInfo { fallback: option_env!("PAGE_ONE_UPDATE_FALLBACK") == Some("1"), os: std::env::consts::OS })
}

#[tauri::command]
pub fn app_relaunch(args: Vec<String>) -> CmdResult<()> {
    let _ = args;
    Err(FileError::not_implemented("app_relaunch"))
}

#[tauri::command]
pub fn app_exit(app: AppHandle, code: i32) {
    app.exit(code);
}

/// Writes `{results}` to the `--self-test` path and exits: 0 only if every result passed.
#[tauri::command]
pub fn selftest_finish(state: State<'_, Launch>, results: Vec<launch::SelfTestResult>) -> CmdResult<()> {
    let Some(st) = state.0.self_test.as_ref() else {
        return Err(FileError::new(ErrorKind::NotGranted, "not running a self-test", None));
    };
    let code = match launch::finish(&st.result_path, &results) {
        Ok(code) => code,
        Err(e) => {
            eprintln!("page-one: could not write self-test results: {e}");
            1
        }
    };
    std::process::exit(code);
}

// ---- tests of the shell_* bodies ---------------------------------------------------
// The app crate needs the system webview library to build, so CI does not run these (its native job
// runs `-p fileio -p launch`). They run on Linux or macOS with a fake opener first on `PATH`.
#[cfg(all(test, unix))]
mod shell_tests {
    use super::{shell_open_folder, shell_open_release_page};
    use fileio::{ErrorKind, Folders};
    use serde_json::json;
    use std::path::{Path, PathBuf};
    use std::sync::{Mutex, MutexGuard, OnceLock};
    use std::time::{Duration, Instant};

    struct Env {
        root: PathBuf,
        record: PathBuf,
        folders: Folders,
    }

    /// One temporary home for the whole run: the app folders resolve from it, and `open` / `xdg-open`
    /// are a script that appends its argument to `record` instead of starting a file manager.
    fn env() -> (MutexGuard<'static, ()>, &'static Env) {
        static LOCK: Mutex<()> = Mutex::new(());
        static ENV: OnceLock<Env> = OnceLock::new();
        let guard = LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let env = ENV.get_or_init(|| {
            let root = std::env::temp_dir().join(format!("page-one-shell-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            let bin = root.join("bin");
            std::fs::create_dir_all(&bin).unwrap();
            let record = root.join("opened.txt");
            let script = format!("#!/bin/sh\nprintf '%s\\n' \"$1\" >> '{}'\n", record.display());
            for name in ["open", "xdg-open"] {
                let p = bin.join(name);
                std::fs::write(&p, &script).unwrap();
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
            }
            let home = root.join("home");
            std::fs::create_dir_all(&home).unwrap();
            std::env::set_var("HOME", &home);
            std::env::set_var("XDG_DATA_HOME", home.join("data"));
            std::env::set_var("XDG_STATE_HOME", home.join("state"));
            std::env::set_var("PATH", format!("{}:{}", bin.display(), std::env::var("PATH").unwrap_or_default()));
            let platform = if cfg!(target_os = "macos") { fileio::Platform::MacOs } else { fileio::Platform::Linux };
            let folders = fileio::resolve_folders(platform, |k| std::env::var(k).ok()).unwrap();
            Env { root, record, folders }
        });
        let _ = std::fs::remove_file(&env.record);
        (guard, env)
    }

    fn opened(env: &Env, n: usize) -> Vec<String> {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let lines: Vec<String> = std::fs::read_to_string(&env.record).unwrap_or_default().lines().map(String::from).collect();
            if lines.len() >= n || Instant::now() > deadline {
                return lines;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    /// Nothing was opened: waits long enough for a spawned opener to have recorded.
    fn nothing_opened(env: &Env) -> bool {
        std::thread::sleep(Duration::from_millis(300));
        !env.record.exists()
    }

    fn script(env: &Env, name: &str, granted: bool) -> String {
        let dir = env.root.join("scripts").join(name);
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join(format!("{name}.fountain"));
        std::fs::write(&p, "INT. ROOM - DAY\n").unwrap();
        let shown = std::fs::canonicalize(&p).unwrap().to_string_lossy().into_owned();
        if granted {
            assert_eq!(fileio::grant_script(&shown).unwrap(), shown);
        }
        shown
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_open_snapshots_folder_opens_the_current_scripts_snapshot_folder() {
        let (_g, env) = env();
        let path = script(env, "alpha", true);
        let entry = fileio::snapshot_write(&path, 1, "INT. ROOM - DAY\n").unwrap();

        shell_open_folder(json!({ "area": "snapshots", "scriptPath": path })).unwrap();

        let lines = opened(env, 1);
        assert_eq!(lines.len(), 1, "opened: {lines:?}");
        let dir = Path::new(&lines[0]);
        assert!(dir.join(&entry.name).is_file(), "{dir:?} does not hold {}", entry.name);
        assert!(dir.starts_with(&env.folders.snapshots));
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_script_with_no_snapshots_yet_gets_its_folder_created_and_opened() {
        let (_g, env) = env();
        let path = script(env, "beta", true);

        shell_open_folder(json!({ "area": "snapshots", "scriptPath": path })).unwrap();

        let lines = opened(env, 1);
        assert_eq!(lines.len(), 1, "opened: {lines:?}");
        assert!(Path::new(&lines[0]).is_dir());
        // The folder opened is the one the first snapshot then goes into.
        let entry = fileio::snapshot_write(&path, 1, "x\n").unwrap();
        assert!(Path::new(&lines[0]).join(&entry.name).is_file());
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_script_not_given_to_the_app_is_refused_and_nothing_is_opened_or_created() {
        let (_g, env) = env();
        let path = script(env, "gamma", false);
        let before = std::fs::read_dir(&env.folders.snapshots).map(|d| d.count()).unwrap_or(0);

        let err = shell_open_folder(json!({ "area": "snapshots", "scriptPath": path })).unwrap_err();
        assert_eq!(err.kind, ErrorKind::NotGranted);
        let err = shell_open_folder(json!({ "area": "script", "scriptPath": path })).unwrap_err();
        assert_eq!(err.kind, ErrorKind::NotGranted);

        assert!(nothing_opened(env));
        assert_eq!(std::fs::read_dir(&env.folders.snapshots).map(|d| d.count()).unwrap_or(0), before);
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_malformed_target_is_refused_and_nothing_is_opened() {
        let (_g, env) = env();
        let path = script(env, "delta", true);
        for target in [
            json!({ "area": "elsewhere" }),
            json!({ "area": "snapshots" }),
            json!({ "area": "script", "scriptPath": 7 }),
            json!("log"),
            json!({ "area": "snapshots", "scriptPath": format!("{path}/../../delta/delta.fountain") }),
        ] {
            let err = shell_open_folder(target.clone()).unwrap_err();
            assert!(matches!(err.kind, ErrorKind::InvalidName | ErrorKind::NotGranted), "{target}: {err:?}");
        }
        assert!(nothing_opened(env));
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_the_other_folder_targets_resolve_natively() {
        let (_g, env) = env();
        let path = script(env, "epsilon", true);
        shell_open_folder(json!({ "area": "script", "scriptPath": path })).unwrap();
        shell_open_folder(json!({ "area": "log" })).unwrap();
        shell_open_folder(json!({ "area": "settings" })).unwrap();
        let lines = opened(env, 3);
        let parent = Path::new(&path).parent().unwrap().to_string_lossy().into_owned();
        assert_eq!(lines, vec![parent, env.folders.log.clone(), env.folders.settings.clone()]);
    }

    // @covers US-009-AC2
    #[test]
    fn us_009_ac2_the_release_page_opened_is_the_one_for_that_version_only() {
        let (_g, env) = env();
        shell_open_release_page("1.0.1".into()).unwrap();
        assert_eq!(opened(env, 1), vec!["https://github.com/mdalfianahmad/page-one/releases/tag/v1.0.1".to_string()]);
    }

    // @covers US-009-AC2
    #[test]
    fn us_009_ac2_a_version_that_is_not_a_version_is_refused_and_nothing_is_opened() {
        let (_g, env) = env();
        for v in ["", "1.0.1&calc", "1.0.1/../../evil", "1.0.1 --x", "v1.0.1", "1..0"] {
            let err = shell_open_release_page(v.into()).unwrap_err();
            assert_eq!(err.kind, ErrorKind::InvalidName, "{v}");
        }
        assert!(nothing_opened(env));
    }
}

// Export dialog helpers (US-080-AC1). Like `shell_tests`, CI does not run these (the app crate needs the
// system webview library; CI's native job runs `-p fileio -p launch`).
#[cfg(all(test, unix))]
mod export_tests {
    use super::{export_start, grant_export};
    use fileio::{ErrorKind, Folders};
    use std::path::PathBuf;

    // @covers US-080-AC1
    #[test]
    fn export_dialog_opens_in_the_scripts_folder_with_its_name_and_the_export_extension() {
        let (dir, name) = export_start("/w/scripts/late-shift.fountain", "pdf").unwrap();
        assert_eq!(dir, PathBuf::from("/w/scripts"));
        assert_eq!(name, "late-shift.pdf");
        let (dir, name) = export_start("/w/scripts/late-shift.fountain", "txt").unwrap();
        assert_eq!(dir, PathBuf::from("/w/scripts"));
        assert_eq!(name, "late-shift.txt");
        assert_eq!(export_start("/w/scripts/late-shift.fountain", "exe").unwrap_err().kind, ErrorKind::InvalidName);
    }

    // @covers US-080-AC1
    #[test]
    fn the_chosen_export_path_is_granted_for_writing_and_the_recent_list_is_unchanged() {
        let root = std::env::temp_dir().join(format!("page-one-export-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("app")).unwrap();
        let app = root.join("app").to_string_lossy().into_owned();
        fileio::init(Folders { settings: app.clone(), snapshots: app.clone(), log: app });
        let root = std::fs::canonicalize(&root).unwrap();
        let script = root.join("late-shift.fountain");
        std::fs::write(&script, "INT. HOUSE - DAY\n").unwrap();
        fileio::grant_script(script.to_str().unwrap()).unwrap();
        let before = fileio::recent_list().unwrap();
        let dest = root.join("late-shift.pdf").to_string_lossy().into_owned();
        assert_eq!(fileio::write_atomic(&dest, "%PDF-1.7").unwrap_err().kind, ErrorKind::NotGranted);

        let granted = grant_export(&dest).unwrap();
        assert_eq!(granted, dest);
        assert_eq!(fileio::recent_list().unwrap(), before);
        fileio::write_atomic(&granted, "%PDF-1.7").unwrap();
        assert_eq!(std::fs::read_to_string(&dest).unwrap(), "%PDF-1.7");
        let _ = std::fs::remove_dir_all(&root);
    }
}
