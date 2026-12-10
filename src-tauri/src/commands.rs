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
pub fn dialog_open_script() -> CmdResult<Option<String>> {
    Err(FileError::not_implemented("dialog_open_script"))
}

#[tauri::command]
pub fn dialog_save_script(suggested_name: String) -> CmdResult<Option<String>> {
    let _ = suggested_name;
    Err(FileError::not_implemented("dialog_save_script"))
}

#[tauri::command]
pub fn shell_open_folder(target: serde_json::Value) -> CmdResult<()> {
    let _ = target;
    Err(FileError::not_implemented("shell_open_folder"))
}

#[tauri::command]
pub fn shell_open_release_page(version: String) -> CmdResult<()> {
    let _ = version;
    Err(FileError::not_implemented("shell_open_release_page"))
}

// ---- app_* and selftest_* ----------------------------------------------------------

#[tauri::command]
pub fn app_launch_args(state: State<'_, Launch>) -> CmdResult<launch::LaunchArgs> {
    Ok(state.0.clone())
}

#[derive(Serialize)]
pub struct BuildInfo {
    fallback: bool,
}

/// `fallback` (US-009) is fixed at build time by the `PAGE_ONE_UPDATE_FALLBACK` variable ("1" = true).
#[tauri::command]
pub fn app_build_info() -> CmdResult<BuildInfo> {
    Ok(BuildInfo { fallback: option_env!("PAGE_ONE_UPDATE_FALLBACK") == Some("1") })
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
