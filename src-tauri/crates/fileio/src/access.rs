//! Path grants (US-079). Every `fileio_*` path is rejected if it is relative or has a `..`
//! segment, then made canonical (symlinks resolved) and checked against the grants, before anything
//! is read or written.

use crate::state;
use crate::{ErrorKind, FileError, Result};
use std::path::{Component, Path, PathBuf};

pub(crate) const FORMAT_GUIDE: &str = "PAGE-ONE-FORMAT.md";

pub(crate) fn not_granted(path: &str) -> FileError {
    FileError::new(ErrorKind::NotGranted, "this path is not one the app was given", Some(path))
}

/// The path as shown to the webview: canonical, without the Windows `\\?\` prefix on drive paths.
pub(crate) fn display(p: &Path) -> String {
    let s = p.to_string_lossy();
    match s.strip_prefix(r"\\?\") {
        Some(rest) if rest.as_bytes().get(1) == Some(&b':') => rest.to_string(),
        _ => s.into_owned(),
    }
}

/// Absolute, no `..`, then canonical. A file that does not exist yet resolves through its folder.
fn canonical(path: &str) -> Result<PathBuf> {
    let p = Path::new(path);
    let dotdot = p.components().any(|c| matches!(c, Component::ParentDir)) || path.split(['/', '\\']).any(|seg| seg == "..");
    if path.is_empty() || !p.is_absolute() || dotdot {
        return Err(not_granted(path));
    }
    let resolved = match std::fs::canonicalize(p) {
        Ok(c) => c,
        Err(_) => {
            let (Some(parent), Some(name)) = (p.parent(), p.file_name()) else { return Err(not_granted(path)) };
            match std::fs::canonicalize(parent) {
                Ok(dir) => dir.join(name),
                Err(_) => return Err(not_granted(path)),
            }
        }
    };
    Ok(PathBuf::from(display(&resolved)))
}

/// Grants a script chosen natively. Directories are refused.
pub(crate) fn grant(path: &str) -> Result<PathBuf> {
    let c = canonical(path)?;
    if c.is_dir() || path.contains(['\n', '\r']) {
        return Err(not_granted(path));
    }
    state::lock().grants.insert(c.clone());
    Ok(c)
}

/// Grants an export destination chosen in the system save dialog (US-080-AC1): write only, that one
/// path, and only a `.pdf` or `.txt` file (any letter case). It is not a script grant, so it reads
/// nothing, allows no siblings or snapshots, and never touches the recent list.
pub(crate) fn grant_export(path: &str) -> Result<PathBuf> {
    let c = canonical(path)?;
    let ext = c.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase);
    if !matches!(ext.as_deref(), Some("pdf" | "txt")) || path.contains(['\n', '\r']) {
        return Err(FileError::new(ErrorKind::InvalidName, "not an export file name", Some(path)));
    }
    if c.is_dir() {
        return Err(not_granted(path));
    }
    state::lock().export_grants.insert(c.clone());
    Ok(c)
}

/// A path `write_atomic` may replace: anything `file` allows, or an export destination.
pub(crate) fn writable(path: &str) -> Result<PathBuf> {
    match file(path) {
        Ok(c) => Ok(c),
        Err(e) => {
            let c = canonical(path)?;
            if state::lock().export_grants.contains(&c) {
                Ok(c)
            } else {
                Err(e)
            }
        }
    }
}

pub(crate) fn revoke(p: &Path) {
    state::lock().grants.remove(p);
}

/// A granted script path.
pub(crate) fn script(path: &str) -> Result<PathBuf> {
    let c = canonical(path)?;
    if state::lock().grants.contains(&c) {
        Ok(c)
    } else {
        Err(not_granted(path))
    }
}

fn stem(script: &Path) -> String {
    script.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

pub(crate) fn temp_name(file_name: &str) -> String {
    format!(".{file_name}.page-one-tmp")
}

/// `<stem>.recovered-<n>.fountain`, n a positive decimal number.
fn is_recovered(script: &Path, name: &str) -> bool {
    let prefix = format!("{}.recovered-", stem(script));
    name.strip_prefix(&prefix)
        .and_then(|r| r.strip_suffix(".fountain"))
        .is_some_and(|n| !n.is_empty() && n.len() <= 9 && n.bytes().all(|b| b.is_ascii_digit()) && n.parse::<u32>().is_ok_and(|v| v >= 1))
}

fn is_allowed_sibling(script: &Path, name: &str) -> bool {
    let own = script.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    name == FORMAT_GUIDE || name == temp_name(&own) || is_recovered(script, name)
}

/// A granted script, or an allowed sibling of one (same folder).
pub(crate) fn file(path: &str) -> Result<PathBuf> {
    let c = canonical(path)?;
    let st = state::lock();
    if st.grants.contains(&c) {
        return Ok(c);
    }
    let (Some(dir), Some(name)) = (c.parent(), c.file_name()) else { return Err(not_granted(path)) };
    let name = name.to_string_lossy();
    let ok = st.grants.iter().any(|g| g.parent() == Some(dir) && is_allowed_sibling(g, &name));
    if ok {
        Ok(c)
    } else {
        Err(not_granted(path))
    }
}

/// The full path of an allowed sibling name for `write_sibling` (not the temp file).
pub(crate) fn sibling(script: &Path, name: &str) -> Result<PathBuf> {
    let plain = !name.contains(['/', '\\', ':']) && name != "." && name != "..";
    if !plain || !(name == FORMAT_GUIDE || is_recovered(script, name)) {
        return Err(FileError::new(ErrorKind::InvalidName, format!("{name} is not an allowed file name here"), None));
    }
    let dir = script.parent().ok_or_else(|| not_granted(&display(script)))?;
    Ok(dir.join(name))
}

/// Names of the allowed siblings that exist (recovered files and the format guide), sorted.
pub(crate) fn existing_siblings(script: &Path) -> std::io::Result<Vec<String>> {
    let Some(dir) = script.parent() else { return Ok(vec![]) };
    let mut out = Vec::new();
    for e in std::fs::read_dir(dir)? {
        let e = e?;
        let name = e.file_name().to_string_lossy().into_owned();
        if (name == FORMAT_GUIDE || is_recovered(script, &name)) && e.file_type()?.is_file() {
            out.push(name);
        }
    }
    out.sort();
    Ok(out)
}
