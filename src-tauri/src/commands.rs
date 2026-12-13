//! Native commands (CONTRACTS.md section 5). Names and argument keys are fixed there; the Tauri
//! drivers in `src/platform/tauri` are the only callers. Every rule that can be tested without a
//! webview (path grants, folder targets, the opener command line, export and relaunch rules) lives in
//! the `fileio` crate, whose tests CI runs; the commands here only adapt it.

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

#[tauri::command]
pub async fn dialog_export(app: AppHandle, script_path: String, ext: String) -> CmdResult<Option<String>> {
    // The system save dialog for an export (US-080-AC1), only for a script granted this run. It opens in
    // the script's folder with `<stem>.<ext>`, filtered to `ext`; its own replace confirmation is the only
    // one. `null` when cancelled; otherwise the chosen path is granted for writing this run, left out of
    // the recent scripts, and returned canonical. Nothing is written here.
    use tauri_plugin_dialog::DialogExt;
    fileio::list_siblings(&script_path)?; // the grant check every fileio_* command makes; reads only
    let (dir, name) = fileio::export_start(&script_path, &ext)?;
    let label = if ext == "pdf" { "PDF" } else { "Plain text" };
    let Some(chosen) = app.dialog().file().set_directory(dir).set_file_name(name).add_filter(label, &[ext.as_str()]).blocking_save_file() else {
        return Ok(None);
    };
    let chosen = chosen.into_path().map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), None))?;
    let Some(path) = chosen.to_str() else {
        return Err(FileError::new(ErrorKind::InvalidName, "the path is not valid Unicode", None));
    };
    fileio::grant_export(path).map(Some) // write-only, this one path; the recent list is never written
}

#[tauri::command]
pub fn shell_open_folder(target: serde_json::Value) -> CmdResult<()> {
    // `FolderTarget` (CONTRACTS.md section 4), resolved natively by `fileio::open_folder`. A missing or
    // non-string field is passed as `None` and refused there; nothing is opened.
    let field = |k: &str| target.get(k).and_then(|v| v.as_str());
    fileio::open_folder(field("area"), field("scriptPath"))
}

#[tauri::command]
pub fn shell_open_release_page(version: String) -> CmdResult<()> {
    // Opens only `https://github.com/mdalfianahmad/page-one/releases/tag/v<version>` (US-009-AC2).
    fileio::open_release_page(&version)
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

/// Restarts the app with `args` (US-006-AC5: after "Restart now" installs an update, with the open script).
/// `fileio::relaunch_args` allows only nothing or the one script granted this run. The restart is the one
/// tauri-plugin-process's `restart` ends in (`tauri::process::restart`, which on macOS also follows a
/// renamed bundle binary), with the new process's arguments replaced: the plugin's own command takes none.
/// A sync command runs on the main thread, where `AppHandle::restart` does the same cleanup first.
/// The restart exits without `RunEvent::Exit`, so the assistant cleanup (US-101-AC6: connections closed,
/// socket file and token removed) runs here first, in the order `mcpbridge::stop_before_restart` fixes:
/// argument check, then stop listening, then restart. A refused relaunch leaves listening as it was.
#[tauri::command]
pub fn app_relaunch(app: AppHandle, args: Vec<String>) -> CmdResult<()> {
    use tauri::Manager;
    let assistant = app.state::<crate::assistant::Assistant>();
    mcpbridge::stop_before_restart(fileio::relaunch_args(&args), || assistant.take_listener(), |args| {
        let mut env = app.env();
        let program = env.args_os.first().cloned().unwrap_or_default();
        env.args_os = std::iter::once(program).chain(args.into_iter().map(Into::into)).collect();
        app.cleanup_before_exit();
        tauri::process::restart(&env)
    })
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
