//! Process-wide state: the app folders and the grants made this run.

use crate::folders::{current_platform, resolve_folders, Folders};
use crate::{AppDataArea, Result};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, OnceLock};

#[derive(Default)]
pub(crate) struct State {
    pub folders: Option<Folders>,
    /// Canonical script paths granted this run.
    pub grants: HashSet<PathBuf>,
    /// Canonical export destinations granted this run: written by `write_atomic`, nothing else.
    pub export_grants: HashSet<PathBuf>,
}

fn cell() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(State::default()))
}

pub(crate) fn lock() -> MutexGuard<'static, State> {
    cell().lock().unwrap_or_else(|p| p.into_inner())
}

/// Sets the settings, snapshots, and log folders. Without a call, the first use resolves them for
/// the running platform from the user's home and environment (`resolve_folders`).
pub fn init(folders: Folders) {
    lock().folders = Some(folders);
}

pub(crate) fn folders() -> Result<Folders> {
    let mut s = lock();
    if s.folders.is_none() {
        s.folders = Some(resolve_folders(current_platform(), |k| std::env::var(k).ok())?);
    }
    Ok(s.folders.clone().unwrap())
}

pub(crate) fn area_dir(area: AppDataArea) -> Result<PathBuf> {
    let f = folders()?;
    Ok(PathBuf::from(match area {
        AppDataArea::Settings => f.settings,
        AppDataArea::Log => f.log,
    }))
}

pub(crate) fn snapshots_dir() -> Result<PathBuf> {
    Ok(PathBuf::from(folders()?.snapshots))
}
