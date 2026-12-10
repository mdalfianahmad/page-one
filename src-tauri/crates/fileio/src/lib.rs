//! Native file access (PRD: Native file access; CONTRACTS.md section 5).
//!
//! S1 skeleton: every operation exists with its final shape and returns `not_implemented`.
//! W-D writes the bodies (atomic save, path grants, watcher, snapshots, app data).
//! This crate has no Tauri dependency, so `cargo test -p fileio` runs on any machine.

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

pub fn read(_path: &str) -> Result<Vec<u8>> {
    Err(FileError::not_implemented("fileio_read"))
}
pub fn stat(_path: &str) -> Result<Option<FileStat>> {
    Err(FileError::not_implemented("fileio_stat"))
}
pub fn write_atomic(_path: &str, _text: &str) -> Result<()> {
    Err(FileError::not_implemented("fileio_write_atomic"))
}
pub fn watch(_path: &str, _on_event: EventSink) -> Result<u32> {
    Err(FileError::not_implemented("fileio_watch"))
}
pub fn unwatch(_watch_id: u32) -> Result<()> {
    Err(FileError::not_implemented("fileio_unwatch"))
}
pub fn grant_recent(_path: &str) -> Result<()> {
    Err(FileError::not_implemented("fileio_grant_recent"))
}
pub fn recent_list() -> Result<Vec<String>> {
    Err(FileError::not_implemented("fileio_recent_list"))
}
pub fn recent_remove(_path: &str) -> Result<()> {
    Err(FileError::not_implemented("fileio_recent_remove"))
}
pub fn list_siblings(_script_path: &str) -> Result<Vec<String>> {
    Err(FileError::not_implemented("fileio_list_siblings"))
}
pub fn write_sibling(_script_path: &str, _name: &str, _text: &str) -> Result<String> {
    Err(FileError::not_implemented("fileio_write_sibling"))
}
pub fn snapshot_list(_script_path: &str) -> Result<Vec<SnapshotEntry>> {
    Err(FileError::not_implemented("fileio_snapshot_list"))
}
pub fn snapshot_write(_script_path: &str, _seq: u32, _text: &str) -> Result<SnapshotEntry> {
    Err(FileError::not_implemented("fileio_snapshot_write"))
}
pub fn snapshot_remove(_script_path: &str, _seq: u32) -> Result<()> {
    Err(FileError::not_implemented("fileio_snapshot_remove"))
}

// ---- appdata_* ---------------------------------------------------------------------

pub fn appdata_read(_area: AppDataArea, _name: &str) -> Result<Option<String>> {
    Err(FileError::not_implemented("appdata_read"))
}
pub fn appdata_write(_area: AppDataArea, _name: &str, _text: &str) -> Result<()> {
    Err(FileError::not_implemented("appdata_write"))
}
pub fn appdata_append(_area: AppDataArea, _name: &str, _text: &str) -> Result<()> {
    Err(FileError::not_implemented("appdata_append"))
}
pub fn appdata_size(_area: AppDataArea, _name: &str) -> Result<u64> {
    Err(FileError::not_implemented("appdata_size"))
}
pub fn appdata_rename(_area: AppDataArea, _from: &str, _to: &str) -> Result<()> {
    Err(FileError::not_implemented("appdata_rename"))
}
pub fn appdata_remove(_area: AppDataArea, _name: &str) -> Result<()> {
    Err(FileError::not_implemented("appdata_remove"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn is_ni<T: std::fmt::Debug>(r: Result<T>) -> bool {
        matches!(r, Err(FileError { kind: ErrorKind::NotImplemented, .. }))
    }

    #[test]
    fn skeleton_every_operation_returns_not_implemented() {
        let s = AppDataArea::Settings;
        assert!(is_ni(read("/a")));
        assert!(is_ni(stat("/a")));
        assert!(is_ni(write_atomic("/a", "x")));
        assert!(is_ni(watch("/a", Box::new(|_| {}))));
        assert!(is_ni(unwatch(1)));
        assert!(is_ni(grant_recent("/a")));
        assert!(is_ni(recent_list()));
        assert!(is_ni(recent_remove("/a")));
        assert!(is_ni(list_siblings("/a")));
        assert!(is_ni(write_sibling("/a", "b", "x")));
        assert!(is_ni(snapshot_list("/a")));
        assert!(is_ni(snapshot_write("/a", 1, "x")));
        assert!(is_ni(snapshot_remove("/a", 1)));
        assert!(is_ni(appdata_read(s, "n")));
        assert!(is_ni(appdata_write(s, "n", "x")));
        assert!(is_ni(appdata_append(s, "n", "x")));
        assert!(is_ni(appdata_size(s, "n")));
        assert!(is_ni(appdata_rename(s, "a", "b")));
        assert!(is_ni(appdata_remove(s, "n")));
    }

    #[test]
    fn error_serialises_to_the_webview_shape() {
        let e = FileError::new(ErrorKind::NotGranted, "no", Some("/x"));
        assert_eq!(serde_json::to_value(&e).unwrap(), serde_json::json!({"kind": "not_granted", "message": "no", "path": "/x"}));
        let e = FileError::not_implemented("fileio_read");
        assert_eq!(serde_json::to_value(&e).unwrap()["kind"], serde_json::json!("not_implemented"));
        assert!(serde_json::to_value(&e).unwrap().get("path").is_none());
    }
}
