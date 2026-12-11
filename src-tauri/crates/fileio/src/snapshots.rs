//! Snapshot folders: one per script inside the app's snapshots folder, named
//! `<script file name>-<first 8 hex of SHA-256 of the full path>`; entries are
//! `<script stem>.<seq as 6 digits>.fountain`.

use crate::access::display;
use crate::atomic::{map_io_error, write_file};
use crate::{sha256::sha256_hex, state, Result, SnapshotEntry};
use std::path::{Path, PathBuf};

pub(crate) fn folder(script: &Path) -> Result<PathBuf> {
    let full = display(script);
    let name = script.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Ok(state::snapshots_dir()?.join(format!("{name}-{}", &sha256_hex(full.as_bytes())[..8])))
}

fn stem(script: &Path) -> String {
    script.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

fn entry_name(script: &Path, seq: u32) -> String {
    format!("{}.{seq:06}.fountain", stem(script))
}

pub(crate) fn list(script: &Path) -> Result<Vec<SnapshotEntry>> {
    let dir = folder(script)?;
    let shown = display(&dir);
    let rd = match std::fs::read_dir(&dir) {
        Ok(rd) => rd,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(map_io_error(e, &shown)),
    };
    let prefix = format!("{}.", stem(script));
    let mut out = Vec::new();
    for e in rd {
        let name = e.map_err(|e| map_io_error(e, &shown))?.file_name().to_string_lossy().into_owned();
        let seq = name
            .strip_prefix(&prefix)
            .and_then(|r| r.strip_suffix(".fountain"))
            .filter(|n| n.len() >= 6 && n.bytes().all(|b| b.is_ascii_digit()))
            .and_then(|n| n.parse::<u32>().ok());
        if let Some(seq) = seq {
            out.push(SnapshotEntry { name, seq });
        }
    }
    out.sort_by_key(|e| e.seq);
    Ok(out)
}

pub(crate) fn write(script: &Path, seq: u32, text: &str) -> Result<SnapshotEntry> {
    let dir = folder(script)?;
    std::fs::create_dir_all(&dir).map_err(|e| map_io_error(e, &display(&dir)))?;
    let name = entry_name(script, seq);
    write_file(&dir.join(&name), text)?;
    Ok(SnapshotEntry { name, seq })
}

pub(crate) fn remove(script: &Path, seq: u32) -> Result<()> {
    let p = folder(script)?.join(entry_name(script, seq));
    match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(map_io_error(e, &display(&p))),
    }
}
