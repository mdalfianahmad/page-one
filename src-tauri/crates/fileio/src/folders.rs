//! Where the settings, snapshots, and log folders live (US-004-AC3, US-005-AC1). One function,
//! `resolve_folders`, used by the app and by the test that compares it with `docs/INSTALL.md`.
//! Every folder is in the per-user data area, named by the bundle identifier; none is inside the
//! app bundle (`/Applications/Page One.app`) or the Windows current-user install folder.

use crate::{ErrorKind, FileError, Result};

/// The `identifier` in `src-tauri/tauri.conf.json` (a test asserts they match).
pub const IDENTIFIER: &str = "com.mdalfianahmad.pageone";
const PRODUCT: &str = "Page One";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Platform {
    MacOs,
    Windows,
    /// Development and CI only; not a shipped target.
    Linux,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Folders {
    pub settings: String,
    pub snapshots: String,
    pub log: String,
}

pub fn current_platform() -> Platform {
    if cfg!(target_os = "macos") {
        Platform::MacOs
    } else if cfg!(windows) {
        Platform::Windows
    } else {
        Platform::Linux
    }
}

fn var(env: &impl Fn(&str) -> Option<String>, k: &str) -> Result<String> {
    match env(k) {
        Some(v) if !v.trim().is_empty() => Ok(v.trim_end_matches(['/', '\\']).to_string()),
        _ => Err(FileError::new(ErrorKind::NotFound, format!("{k} is not set"), None)),
    }
}

/// macOS: `~/Library/Application Support/<id>` (settings), `.../snapshots`, `~/Library/Logs/<id>`.
/// Windows: `%APPDATA%\<id>` (settings), `...\snapshots`, `%LOCALAPPDATA%\<id>\logs`.
/// Linux (development and CI only): `$XDG_DATA_HOME/<id>` (settings), `.../snapshots`,
/// `$XDG_STATE_HOME/<id>/logs` (defaults `~/.local/share`, `~/.local/state`).
pub fn resolve_folders(platform: Platform, env: impl Fn(&str) -> Option<String>) -> Result<Folders> {
    Ok(match platform {
        Platform::MacOs => {
            let home = var(&env, "HOME")?;
            let settings = format!("{home}/Library/Application Support/{IDENTIFIER}");
            Folders { snapshots: format!("{settings}/snapshots"), log: format!("{home}/Library/Logs/{IDENTIFIER}"), settings }
        }
        Platform::Windows => {
            let roaming = var(&env, "APPDATA")?;
            let local = var(&env, "LOCALAPPDATA")?;
            let settings = format!("{roaming}\\{IDENTIFIER}");
            Folders { snapshots: format!("{settings}\\snapshots"), log: format!("{local}\\{IDENTIFIER}\\logs"), settings }
        }
        Platform::Linux => {
            let base = match var(&env, "XDG_DATA_HOME") {
                Ok(v) => v,
                Err(_) => format!("{}/.local/share", var(&env, "HOME")?),
            };
            let state = match var(&env, "XDG_STATE_HOME") {
                Ok(v) => v,
                Err(_) => format!("{}/.local/state", var(&env, "HOME")?),
            };
            let settings = format!("{base}/{IDENTIFIER}");
            // The log folder is kept outside the settings folder, as on macOS and Windows.
            Folders { snapshots: format!("{settings}/snapshots"), log: format!("{state}/{IDENTIFIER}/logs"), settings }
        }
    })
}

/// Where the app itself is installed: the bundle on macOS; on Windows the NSIS current-user folder
/// (both layouts Tauri's installer has used). Linux has no installed form.
pub fn install_paths(platform: Platform, env: impl Fn(&str) -> Option<String>) -> Result<Vec<String>> {
    Ok(match platform {
        Platform::MacOs => vec![format!("/Applications/{PRODUCT}.app")],
        Platform::Windows => {
            let local = var(&env, "LOCALAPPDATA")?;
            vec![format!("{local}\\{PRODUCT}"), format!("{local}\\Programs\\{PRODUCT}")]
        }
        Platform::Linux => vec![],
    })
}
