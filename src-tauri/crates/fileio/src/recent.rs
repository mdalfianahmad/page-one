//! The native recent list (newest first), kept in the settings folder as one path per line. Only
//! paths in this list can be granted again with `fileio_grant_recent`.

use crate::{appdata, AppDataArea, Result};
use std::sync::Mutex;

const FILE: &str = "recent-scripts.txt";
static LOCK: Mutex<()> = Mutex::new(());

fn load() -> Result<Vec<String>> {
    Ok(appdata::read(AppDataArea::Settings, FILE)?
        .unwrap_or_default()
        .lines()
        .filter(|l| !l.is_empty())
        .map(str::to_string)
        .collect())
}

fn store(list: &[String]) -> Result<()> {
    let mut text = list.join("\n");
    text.push('\n');
    appdata::write(AppDataArea::Settings, FILE, &text)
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
