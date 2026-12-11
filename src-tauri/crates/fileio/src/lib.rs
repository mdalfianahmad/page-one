//! Native file access (PRD: Native file access; CONTRACTS.md section 5).
//!
//! Every public function below is the body of the Tauri command of the same name in
//! `src-tauri/src/commands.rs`, so tests that call them call the command entry point.
//! Paths are checked by `access` before any read or write (US-079). Saves go through `atomic`
//! (US-071). This crate has no Tauri dependency, so `cargo test -p fileio` runs on any machine.

mod access;
mod appdata;
mod atomic;
mod folders;
mod recent;
mod shell;
mod sha256;
mod snapshots;
mod state;
mod watch;

pub use folders::{install_paths, resolve_folders, Folders, Platform, IDENTIFIER};
pub use sha256::sha256_hex;
pub use shell::{export_start, open_folder, open_release_page, opener_command, release_page_url, relaunch_args, OpenTarget, Opener};
pub use state::init;

use serde::{Deserialize, Serialize};

/// Error kinds shared with the webview (`DriverErrorKind` in `src/platform/types.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorKind {
    NotGranted,
    NotFound,
    Permission,
    DiskFull,
    Busy,
    InvalidName,
    Network,
    Malformed,
    Signature,
    Cancelled,
    NotImplemented,
    Io,
}

/// The rejection shape of every native command: `{kind, message, path?}`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileError {
    pub kind: ErrorKind,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
}

impl FileError {
    pub fn new(kind: ErrorKind, message: impl Into<String>, path: Option<&str>) -> Self {
        Self { kind, message: message.into(), path: path.map(str::to_string) }
    }
    pub fn not_implemented(command: &str) -> Self {
        Self::new(ErrorKind::NotImplemented, format!("{command} is not implemented yet"), None)
    }
}

impl std::fmt::Display for FileError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}: {}", self.kind, self.message)
    }
}

impl std::error::Error for FileError {}

pub type Result<T> = std::result::Result<T, FileError>;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub size: u64,
    pub mtime_ms: f64,
    pub readonly: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FileEventKind {
    Modify,
    Create,
    Remove,
    Rename,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileEvent {
    pub path: String,
    pub kind: FileEventKind,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SnapshotEntry {
    pub name: String,
    pub seq: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppDataArea {
    Settings,
    Log,
}

/// Receives watcher events. The Tauri layer forwards them to a `Channel<FileEvent>`.
pub type EventSink = Box<dyn Fn(FileEvent) + Send + Sync + 'static>;

// ---- fileio_* ----------------------------------------------------------------------

pub fn read(path: &str) -> Result<Vec<u8>> {
    let p = access::file(path)?;
    std::fs::read(&p).map_err(|e| atomic::map_io_error(e, path))
}
pub fn stat(path: &str) -> Result<Option<FileStat>> {
    let p = access::file(path)?;
    match std::fs::metadata(&p) {
        Ok(m) => {
            let mtime_ms = m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0.0, |d| d.as_secs_f64() * 1000.0);
            Ok(Some(FileStat { size: m.len(), mtime_ms, readonly: m.permissions().readonly() }))
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(atomic::map_io_error(e, path)),
    }
}
pub fn write_atomic(path: &str, text: &str) -> Result<()> {
    let p = access::writable(path)?;
    atomic::write_single_flight(&p, path, text)
}
pub fn watch(path: &str, on_event: EventSink) -> Result<u32> {
    let p = access::file(path)?;
    Ok(watch::start(p, path.to_string(), on_event))
}
pub fn unwatch(watch_id: u32) -> Result<()> {
    watch::stop(watch_id);
    Ok(())
}
/// Grants a script chosen natively (system dialog, file drop, launch argument) and puts it at the
/// top of the recent list. Not a command: only the native side calls it. Returns the canonical path.
pub fn grant_script(path: &str) -> Result<String> {
    let p = access::grant(path)?;
    let s = access::display(&p);
    recent::add(&s)?;
    Ok(s)
}
/// Grants the export dialog's chosen path for writing this run (US-080-AC1), without the recent list:
/// see `access::grant_export`. Not a command: only `dialog_export` calls it. Returns the canonical path.
pub fn grant_export(path: &str) -> Result<String> {
    access::grant_export(path).map(|p| access::display(&p))
}
pub fn grant_recent(path: &str) -> Result<()> {
    if !recent::list()?.iter().any(|r| r == path) {
        return Err(access::not_granted(path));
    }
    let p = access::grant(path)?;
    if access::display(&p) != path {
        // The recent entry now resolves somewhere else (for example, it became a symlink).
        access::revoke(&p);
        return Err(access::not_granted(path));
    }
    Ok(())
}
pub fn recent_list() -> Result<Vec<String>> {
    recent::list()
}
pub fn recent_remove(path: &str) -> Result<()> {
    recent::remove(path)
}
pub fn list_siblings(script_path: &str) -> Result<Vec<String>> {
    let p = access::script(script_path)?;
    access::existing_siblings(&p).map_err(|e| atomic::map_io_error(e, script_path))
}
pub fn write_sibling(script_path: &str, name: &str, text: &str) -> Result<String> {
    let p = access::script(script_path)?;
    let target = access::sibling(&p, name)?;
    let shown = access::display(&target);
    atomic::write_single_flight(&target, &shown, text)?;
    Ok(shown)
}
pub fn snapshot_list(script_path: &str) -> Result<Vec<SnapshotEntry>> {
    let p = access::script(script_path)?;
    snapshots::list(&p)
}
pub fn snapshot_write(script_path: &str, seq: u32, text: &str) -> Result<SnapshotEntry> {
    let p = access::script(script_path)?;
    snapshots::write(&p, seq, text)
}
pub fn snapshot_remove(script_path: &str, seq: u32) -> Result<()> {
    let p = access::script(script_path)?;
    snapshots::remove(&p, seq)
}

// ---- appdata_* ---------------------------------------------------------------------

pub fn appdata_read(area: AppDataArea, name: &str) -> Result<Option<String>> {
    appdata::read(area, name)
}
pub fn appdata_write(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    appdata::write(area, name, text)
}
pub fn appdata_append(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    appdata::append(area, name, text)
}
pub fn appdata_size(area: AppDataArea, name: &str) -> Result<u64> {
    appdata::size(area, name)
}
pub fn appdata_rename(area: AppDataArea, from: &str, to: &str) -> Result<()> {
    appdata::rename(area, from, to)
}
pub fn appdata_remove(area: AppDataArea, name: &str) -> Result<()> {
    appdata::remove(area, name)
}

/// Test controls for the save path (US-071 tests). Not used by the app.
#[doc(hidden)]
pub mod testing {
    pub use crate::atomic::testing::*;
    pub fn map_io_error(e: std::io::Error, path: &str) -> super::FileError {
        crate::atomic::map_io_error(e, path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn error_serialises_to_the_webview_shape() {
        let e = FileError::new(ErrorKind::NotGranted, "no", Some("/x"));
        assert_eq!(serde_json::to_value(&e).unwrap(), serde_json::json!({"kind": "not_granted", "message": "no", "path": "/x"}));
        let e = FileError::not_implemented("fileio_read");
        assert_eq!(serde_json::to_value(&e).unwrap()["kind"], serde_json::json!("not_implemented"));
        assert!(serde_json::to_value(&e).unwrap().get("path").is_none());
    }
}
