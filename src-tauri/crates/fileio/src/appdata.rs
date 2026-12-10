//! `appdata_*`: plain file names inside the app's settings or log folder.

use crate::access::display;
use crate::atomic::{map_io_error, write_file};
use crate::{state, AppDataArea, ErrorKind, FileError, Result};
use std::io::Write;
use std::path::PathBuf;

fn path(area: AppDataArea, name: &str) -> Result<PathBuf> {
    let plain = !name.is_empty()
        && name != "."
        && name != ".."
        && !name.contains(['/', '\\', ':', '\0'])
        && name.trim() == name;
    if !plain {
        return Err(FileError::new(ErrorKind::InvalidName, format!("{name:?} is not a plain file name"), None));
    }
    Ok(state::area_dir(area)?.join(name))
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
    match std::fs::read_to_string(&p) {
        Ok(t) => Ok(Some(t)),
        Err(e) if missing(&e) => Ok(None),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}

pub(crate) fn write(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    let p = path(area, name)?;
    ensure_dir(&p)?;
    write_file(&p, text)
}

pub(crate) fn append(area: AppDataArea, name: &str, text: &str) -> Result<()> {
    let p = path(area, name)?;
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
    match std::fs::metadata(&p) {
        Ok(m) => Ok(m.len()),
        Err(e) if missing(&e) => Ok(0),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}

pub(crate) fn rename(area: AppDataArea, from: &str, to: &str) -> Result<()> {
    let (a, b) = (path(area, from)?, path(area, to)?);
    match std::fs::rename(&a, &b) {
        Ok(()) => Ok(()),
        Err(e) if missing(&e) && !a.exists() => Ok(()),
        Err(e) => Err(map_io_error(e, &display(&a))),
    }
}

pub(crate) fn remove(area: AppDataArea, name: &str) -> Result<()> {
    let p = path(area, name)?;
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if missing(&e) => Ok(()),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}
