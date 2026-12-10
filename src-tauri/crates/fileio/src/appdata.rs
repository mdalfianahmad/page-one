//! `appdata_*`: plain file names inside the app's settings or log folder.
//!
//! Every operation acts only on a regular file directly in the area folder (US-079-AC2). It never
//! acts on a folder or a symlink, and the names of the app's own folders (`native`, `snapshots`,
//! the log folder, in any letter case) are refused as source and as target. So the interface can
//! never read, forge, move, or wipe the native recent list, the snapshots, or the log folder, on
//! any layout, including one where those folders sit inside the settings folder.

use crate::access::display;
use crate::atomic::{map_io_error, write_file};
use crate::{recent, state, AppDataArea, ErrorKind, FileError, Result};
use std::io::Write;
use std::path::{Path, PathBuf};

/// Folder names the app owns, refused in every area whatever the layout.
const RESERVED: [&str; 4] = [recent::DIR, "snapshots", "logs", "log"];

fn invalid(name: &str, why: &str) -> FileError {
    FileError::new(ErrorKind::InvalidName, format!("{name:?} {why}"), None)
}

/// The first component of `inner` below `area`, if `inner` is inside `area` (an app folder there).
fn first_component_below(area: &Path, inner: &Path) -> Option<String> {
    inner.strip_prefix(area).ok()?.components().next().map(|c| c.as_os_str().to_string_lossy().into_owned())
}

/// True when `name` names one of the app's own folders in `area`: a fixed name, or the first
/// component of any app folder that this layout puts inside the area folder.
fn reserved(area_dir: &Path, name: &str) -> Result<bool> {
    let lower = name.to_lowercase();
    if RESERVED.iter().any(|r| *r == lower) {
        return Ok(true);
    }
    let f = state::folders()?;
    let owned = [PathBuf::from(&f.settings).join(recent::DIR), PathBuf::from(&f.snapshots), PathBuf::from(&f.log), PathBuf::from(&f.settings)];
    Ok(owned.iter().filter_map(|o| first_component_below(area_dir, o)).any(|c| c.to_lowercase() == lower))
}

fn path(area: AppDataArea, name: &str) -> Result<PathBuf> {
    // Trailing dots and spaces are dropped by Windows, so `native.` would name `native`.
    let plain = !name.is_empty()
        && name != "."
        && name != ".."
        && !name.contains(['/', '\\', ':', '\0'])
        && name.trim() == name
        && !name.ends_with('.');
    if !plain {
        return Err(invalid(name, "is not a plain file name"));
    }
    let dir = state::area_dir(area)?;
    if reserved(&dir, name)? {
        return Err(invalid(name, "is reserved for the app's own folders"));
    }
    Ok(dir.join(name))
}

/// `Ok(true)` for a regular file, `Ok(false)` when nothing is there; a folder, a symlink, or any
/// other entry is refused. Nothing in `appdata_*` creates a folder or link in the area folder, so
/// the interface cannot put one there between this check and the operation.
fn regular(p: &Path, name: &str) -> Result<bool> {
    match std::fs::symlink_metadata(p) {
        Ok(m) if m.file_type().is_file() => Ok(true),
        Ok(_) => Err(invalid(name, "is not a file the app can use here")),
        Err(e) if missing(&e) => Ok(false),
        Err(e) => Err(map_io_error(e, &display(p))),
    }
}

fn ensure_dir(p: &std::path::Path) -> Result<()> {
    let dir = p.parent().expect("area file has a folder");
    std::fs::create_dir_all(dir).map_err(|e| map_io_error(e, &display(dir)))
}

fn missing(e: &std::io::Error) -> bool {
    e.kind() == std::io::ErrorKind::NotFound
}

pub(crate) fn read(area: AppDataArea, name: &str) -> Result<Option<String>> {
    let p = path(area, name)?;
    if !regular(&p, name)? {
        return Ok(None);
    }
    match std::fs::read_to_string(&p) {
        Ok(t) => Ok(Some(t)),
        Err(e) if missing(&e) => Ok(None),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}

pub(crate) fn write(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    let p = path(area, name)?;
    regular(&p, name)?;
    ensure_dir(&p)?;
    write_file(&p, text)
}

pub(crate) fn append(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    let p = path(area, name)?;
    regular(&p, name)?;
    ensure_dir(&p)?;
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&p)
        .and_then(|mut f| f.write_all(text.as_bytes()))
        .map_err(|e| map_io_error(e, &display(&p)))
}

pub(crate) fn size(area: AppDataArea, name: &str) -> Result<u64> {
    let p = path(area, name)?;
    if !regular(&p, name)? {
        return Ok(0);
    }
    match std::fs::metadata(&p) {
        Ok(m) => Ok(m.len()),
        Err(e) if missing(&e) => Ok(0),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}

pub(crate) fn rename(area: AppDataArea, from: &str, to: &str) -> Result<()> {
    let (a, b) = (path(area, from)?, path(area, to)?);
    if !regular(&a, from)? {
        return Ok(()); // `from` missing: no-op
    }
    regular(&b, to)?;
    match std::fs::rename(&a, &b) {
        Ok(()) => Ok(()),
        Err(e) if missing(&e) && !a.exists() => Ok(()),
        Err(e) => Err(map_io_error(e, &display(&a))),
    }
}

pub(crate) fn remove(area: AppDataArea, name: &str) -> Result<()> {
    let p = path(area, name)?;
    if !regular(&p, name)? {
        return Ok(());
    }
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if missing(&e) => Ok(()),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}
