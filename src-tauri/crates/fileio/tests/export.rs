//! The export dialog's native rules (US-080-AC1): where it starts, and the grant for the chosen path.
//! Moved here from `src-tauri/src/commands.rs` so CI's native job runs them.
mod common;
use common::*;
use fileio::ErrorKind;
use std::path::{Path, PathBuf};

fn refused<T: std::fmt::Debug>(r: fileio::Result<T>) -> ErrorKind {
    match r {
        Err(e) => e.kind,
        Ok(v) => panic!("expected a refusal, got {v:?}"),
    }
}

/// The recent-list test swaps the list's folder for a moment, so tests that grant scripts take turns.
fn serial() -> std::sync::MutexGuard<'static, ()> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    LOCK.lock().unwrap_or_else(|p| p.into_inner())
}

fn recent_file() -> PathBuf {
    root().join("app").join("settings").join("native").join("recent-scripts.txt")
}

fn granted_script(tag: &str) -> (PathBuf, String) {
    let d = dir(tag);
    let script = d.join("late-shift.fountain");
    std::fs::write(&script, "INT. HOUSE - DAY\n").unwrap();
    let shown = fileio::grant_script(&s(&script)).unwrap();
    (d, shown)
}

// @covers US-080-AC1
#[test]
fn us_080_ac1_export_dialog_opens_in_the_scripts_folder_with_its_name_and_the_export_extension() {
    let base = if cfg!(windows) { r"C:\w\scripts" } else { "/w/scripts" };
    let script = Path::new(base).join("late-shift.fountain");
    let (dir, name) = fileio::export_start(&s(&script), "pdf").unwrap();
    assert_eq!(dir, PathBuf::from(base));
    assert_eq!(name, "late-shift.pdf");
    let (dir, name) = fileio::export_start(&s(&script), "txt").unwrap();
    assert_eq!(dir, PathBuf::from(base));
    assert_eq!(name, "late-shift.txt");
    for ext in ["exe", "PDF", "", "pdf/../x", "fountain"] {
        assert_eq!(refused(fileio::export_start(&s(&script), ext)), ErrorKind::InvalidName, "{ext}");
    }
}

// @covers US-080-AC1
#[test]
fn us_080_ac1_the_chosen_export_path_is_granted_for_writing_and_the_recent_list_is_unchanged() {
    let _g = serial();
    let (d, _script) = granted_script("export-grant");
    let before = std::fs::read(recent_file()).unwrap();
    let dest = s(&d.join("late-shift.pdf"));
    assert_eq!(refused(fileio::write_atomic(&dest, "%PDF-1.7")), ErrorKind::NotGranted);

    let granted = fileio::grant_export(&dest).unwrap();
    assert_eq!(granted, dest);
    fileio::write_atomic(&granted, "%PDF-1.7").unwrap();
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "%PDF-1.7");
    // A second export to the same place (the replace case).
    fileio::write_atomic(&granted, "%PDF-1.7 again").unwrap();
    assert_eq!(std::fs::read(recent_file()).unwrap(), before);
    assert!(!fileio::recent_list().unwrap().contains(&dest));
}

// @covers US-080-AC1
#[test]
fn us_080_ac1_the_export_grant_never_writes_the_recent_list_even_when_it_cannot_be_written() {
    let _g = serial();
    let (d, _script) = granted_script("export-no-recent");
    let before = std::fs::read(recent_file()).unwrap();
    #[cfg(unix)]
    let native = recent_file().parent().unwrap().to_path_buf();
    // For the length of this call, any write to the recent list fails: on unix its folder is swapped for a
    // symlink (the recent list refuses to write through one, whoever runs the test); on Windows the file is
    // read-only.
    #[cfg(unix)]
    let aside = {
        let aside = native.with_file_name("native-aside");
        std::fs::rename(&native, &aside).unwrap();
        std::os::unix::fs::symlink(&aside, &native).unwrap();
        aside
    };
    #[cfg(windows)]
    {
        let mut p = std::fs::metadata(recent_file()).unwrap().permissions();
        p.set_readonly(true);
        std::fs::set_permissions(recent_file(), p).unwrap();
    }
    let dest = s(&d.join("late-shift.txt"));
    let result = fileio::grant_export(&dest);
    #[cfg(unix)]
    {
        std::fs::remove_file(&native).unwrap();
        std::fs::rename(&aside, &native).unwrap();
    }
    #[cfg(windows)]
    {
        let mut p = std::fs::metadata(recent_file()).unwrap().permissions();
        #[allow(clippy::permissions_set_readonly_false)]
        p.set_readonly(false);
        std::fs::set_permissions(recent_file(), p).unwrap();
    }
    assert_eq!(result.unwrap(), dest);
    assert_eq!(std::fs::read(recent_file()).unwrap(), before);
    fileio::write_atomic(&dest, "FADE IN:").unwrap();
}

// @covers US-080-AC1
#[test]
fn us_080_ac1_the_export_grant_is_only_for_writing_that_one_pdf_or_txt_path() {
    let _g = serial();
    let (d, script) = granted_script("export-narrow");
    let dest = s(&d.join("late-shift.pdf"));
    std::fs::write(&dest, "old").unwrap();
    fileio::grant_export(&dest).unwrap();

    // Write only: not read, stat, watch, or used as a script.
    assert_eq!(refused(fileio::read(&dest)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::stat(&dest)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::watch(&dest, Box::new(|_| {}))), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::list_siblings(&dest)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::snapshot_list(&dest)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::write_sibling(&dest, "PAGE-ONE-FORMAT.md", "x")), ErrorKind::NotGranted);
    fileio::write_atomic(&dest, "%PDF-1.7").unwrap();

    // That one path: not a neighbour.
    assert_eq!(refused(fileio::write_atomic(&s(&d.join("other.pdf")), "x")), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::write_atomic(&s(&d.join("late-shift.txt")), "x")), ErrorKind::NotGranted);

    // Only `.pdf` or `.txt` (any letter case, as a save dialog may return it); nothing is granted otherwise.
    fileio::grant_export(&s(&d.join("UPPER.PDF"))).unwrap();
    for name in ["draft.fountain", "evil.exe", "noext", "pdf", ".pdf.sh", "x.pdf.command"] {
        let p = s(&d.join(name));
        assert_eq!(refused(fileio::grant_export(&p)), ErrorKind::InvalidName, "{name}");
        assert_eq!(refused(fileio::write_atomic(&p, "x")), ErrorKind::NotGranted, "{name}");
    }
    // Not a folder, not a relative path, not a `..` path.
    std::fs::create_dir_all(d.join("folder.pdf")).unwrap();
    assert!(fileio::grant_export(&s(&d.join("folder.pdf"))).is_err());
    assert_eq!(refused(fileio::grant_export("late-shift.pdf")), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::grant_export(&format!("{}/../x.pdf", s(&d)))), ErrorKind::NotGranted);

    // The script itself keeps its full grant.
    assert_eq!(fileio::read(&script).unwrap(), b"INT. HOUSE - DAY\n");
}
