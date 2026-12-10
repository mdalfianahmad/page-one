//! Shared helpers for the fileio integration tests. Every test calls the same public functions the
//! Tauri commands in `src-tauri/src/commands.rs` call (the command entry points).
#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::OnceLock;

static ROOT: OnceLock<PathBuf> = OnceLock::new();
static NEXT: AtomicU32 = AtomicU32::new(0);

/// One temporary root per test binary; the app folders live inside it.
pub fn root() -> &'static Path {
    ROOT.get_or_init(|| {
        let p = std::env::temp_dir().join(format!("page-one-fileio-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        let p = std::fs::canonicalize(&p).unwrap();
        // Windows: drop the `\\?\` prefix so joined paths behave as the app's paths do.
        let p = PathBuf::from(p.to_string_lossy().trim_start_matches(r"\\?\").to_string());
        fileio::init(fileio::Folders {
            settings: p.join("app").join("settings").to_string_lossy().into_owned(),
            snapshots: p.join("app").join("snapshots").to_string_lossy().into_owned(),
            log: p.join("app").join("log").to_string_lossy().into_owned(),
        });
        p
    })
}

/// A fresh, empty folder for one test.
pub fn dir(tag: &str) -> PathBuf {
    let d = root().join(format!("{tag}-{}", NEXT.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&d).unwrap();
    d
}

pub fn s(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

/// Every file name in a folder, sorted, with contents: the "same read before and after".
pub fn listing(d: &Path) -> Vec<(String, Vec<u8>)> {
    let mut v: Vec<(String, Vec<u8>)> = std::fs::read_dir(d)
        .unwrap()
        .map(|e| {
            let e = e.unwrap();
            let bytes = if e.path().is_file() { std::fs::read(e.path()).unwrap() } else { Vec::new() };
            (e.file_name().to_string_lossy().into_owned(), bytes)
        })
        .collect();
    v.sort();
    v
}

pub fn fixture(name: &str) -> String {
    let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures").join(name);
    std::fs::read_to_string(p).unwrap()
}

pub fn repo_file(rel: &str) -> String {
    std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..").join(rel)).unwrap()
}
