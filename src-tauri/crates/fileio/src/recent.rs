//! The native recent list (newest first), one path per line. Only paths in this list can be
//! granted again with `fileio_grant_recent`. It lives in a subfolder of the settings folder
//! (`native/recent-scripts.txt`): `appdata_*` names are plain file names with no separator, so the
//! interface can never read or write it, under any spelling (US-079-AC1/AC2). `appdata_*` also
//! refuses the name `native` and never moves a folder, so the folder cannot be swapped either. As a
//! last guard, the list is honoured only from a real folder and a regular file: if either is a
//! symlink or anything else, no recent path is granted and nothing is written through it.

use crate::access::display;
use crate::atomic::{map_io_error, write_file};
use crate::{state, AppDataArea, ErrorKind, FileError, Result};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub(crate) const DIR: &str = "native";
const FILE: &str = "recent-scripts.txt";
static LOCK: Mutex<()> = Mutex::new(());

fn file() -> Result<PathBuf> {
    Ok(state::area_dir(AppDataArea::Settings)?.join(DIR).join(FILE))
}

/// The entry at `p` is absent, or is a real folder (`dir`) / regular file, not a symlink.
fn genuine(p: &Path, dir: bool) -> Result<bool> {
    match std::fs::symlink_metadata(p) {
        Ok(m) => Ok(if dir { m.file_type().is_dir() } else { m.file_type().is_file() }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(true),
        Err(e) => Err(map_io_error(e, &display(p))),
    }
}

fn not_genuine(p: &Path) -> FileError {
    FileError::new(ErrorKind::Io, "the recent list is not in the app's own folder", Some(&display(p)))
}

fn load() -> Result<Vec<String>> {
    let p = file()?;
    let dir = p.parent().expect("recent file has a folder");
    if !genuine(dir, true)? || !genuine(&p, false)? {
        return Ok(Vec::new()); // grants nothing
    }
    let text = match std::fs::read_to_string(&p) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => return Err(map_io_error(e, &display(&p))),
    };
    Ok(text
        .lines()
        .filter(|l| !l.is_empty())
        .map(str::to_string)
        .collect())
}

fn store(list: &[String]) -> Result<()> {
    let mut text = list.join("\n");
    text.push('\n');
    let p = file()?;
    let dir = p.parent().expect("recent file has a folder");
    if !genuine(dir, true)? {
        return Err(not_genuine(dir));
    }
    if !genuine(&p, false)? {
        return Err(not_genuine(&p));
    }
    std::fs::create_dir_all(dir).map_err(|e| map_io_error(e, &display(dir)))?;
    write_file(&p, &text)
}

pub(crate) fn list() -> Result<Vec<String>> {
    let _g = LOCK.lock().unwrap_or_else(|p| p.into_inner());
    load()
}

pub(crate) fn add(path: &str) -> Result<()> {
    let _g = LOCK.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = load()?;
    l.retain(|p| p != path);
    l.insert(0, path.to_string());
    store(&l)
}

pub(crate) fn remove(path: &str) -> Result<()> {
    let _g = LOCK.lock().unwrap_or_else(|p| p.into_inner());
    let mut l = load()?;
    let n = l.len();
    l.retain(|p| p != path);
    if l.len() != n {
        store(&l)?;
    }
    Ok(())
}
