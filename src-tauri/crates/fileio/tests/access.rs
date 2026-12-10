//! US-079: file access is limited to granted scripts, their allowed siblings, and the app folders.
mod common;
use common::*;
use fileio::{AppDataArea, ErrorKind};

fn refused<T: std::fmt::Debug>(r: fileio::Result<T>) -> ErrorKind {
    match r {
        Err(e) => e.kind,
        Ok(v) => panic!("expected a refusal, got {v:?}"),
    }
}

// @covers US-079-AC1
#[test]
fn us_079_ac1_accepts_only_granted_script_its_allowed_siblings_and_app_folders() {
    let d = dir("ac1");
    let script = d.join("late.fountain");
    std::fs::write(&script, "INT. ROOM - DAY\n").unwrap();
    std::fs::write(d.join("other.fountain"), "OTHER\n").unwrap();

    // Before any grant, the script is refused.
    assert_eq!(refused(fileio::read(&s(&script))), ErrorKind::NotGranted);

    // A grant (dialog, drop, launch argument) makes the script readable and writable.
    let granted = fileio::grant_script(&s(&script)).unwrap();
    assert_eq!(fileio::read(&granted).unwrap(), b"INT. ROOM - DAY\n");
    fileio::write_atomic(&s(&script), "EXT. YARD - NIGHT\n").unwrap();
    assert_eq!(std::fs::read_to_string(&script).unwrap(), "EXT. YARD - NIGHT\n");
    assert!(fileio::stat(&s(&script)).unwrap().is_some());

    // Allowed siblings in the same folder.
    let rec = fileio::write_sibling(&s(&script), "late.recovered-1.fountain", "R").unwrap();
    assert_eq!(fileio::read(&rec).unwrap(), b"R");
    let fmt = fileio::write_sibling(&s(&script), "PAGE-ONE-FORMAT.md", "F").unwrap();
    assert_eq!(fileio::read(&fmt).unwrap(), b"F");
    assert_eq!(fileio::list_siblings(&s(&script)).unwrap(), vec!["PAGE-ONE-FORMAT.md", "late.recovered-1.fountain"]);
    assert_eq!(fileio::stat(&s(&d.join(".late.fountain.page-one-tmp"))).unwrap(), None);

    // A different script in the same folder is not granted by its neighbour.
    assert_eq!(refused(fileio::read(&s(&d.join("other.fountain")))), ErrorKind::NotGranted);

    // App folders: settings and log by name, snapshots by script.
    fileio::appdata_write(AppDataArea::Settings, "settings.json", "{}").unwrap();
    assert_eq!(fileio::appdata_read(AppDataArea::Settings, "settings.json").unwrap().as_deref(), Some("{}"));
    fileio::appdata_append(AppDataArea::Log, "page-one.log", "a\n").unwrap();
    assert_eq!(fileio::appdata_size(AppDataArea::Log, "page-one.log").unwrap(), 2);
    let snap = fileio::snapshot_write(&s(&script), 1, "S").unwrap();
    assert_eq!(snap.seq, 1);
    let settings = root().join("app").join("settings").join("settings.json");
    assert!(settings.is_file(), "settings land in the settings folder");

    // The recent list grants a path only if it is in the native list.
    assert!(fileio::recent_list().unwrap().contains(&granted));
    fileio::grant_recent(&granted).unwrap();
    assert_eq!(refused(fileio::grant_recent(&s(&d.join("other.fountain")))), ErrorKind::NotGranted);
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_any_other_path_is_refused_and_nothing_is_read_or_written() {
    let d = dir("ac2");
    let inside = d.join("in");
    std::fs::create_dir_all(&inside).unwrap();
    let script = inside.join("mine.fountain");
    std::fs::write(&script, "MINE\n").unwrap();
    fileio::grant_script(&s(&script)).unwrap();

    let outside = d.join("secret.txt");
    std::fs::write(&outside, "SECRET").unwrap();
    let dotdot = format!("{}{}..{}secret.txt", s(&inside), std::path::MAIN_SEPARATOR, std::path::MAIN_SEPARATOR);
    let dotdot_script = format!("{}{}..{}in{}mine.fountain", s(&inside), std::path::MAIN_SEPARATOR, std::path::MAIN_SEPARATOR, std::path::MAIN_SEPARATOR);
    let missing = s(&d.join("new.fountain"));

    let before = (listing(&d), listing(&inside));

    // Ungranted, `..` (even one that lands on the granted script), and not-yet-existing paths.
    for p in [s(&outside), dotdot.clone(), dotdot_script.clone(), missing.clone(), "relative.fountain".to_string()] {
        assert_eq!(refused(fileio::read(&p)), ErrorKind::NotGranted, "read {p}");
        assert_eq!(refused(fileio::stat(&p)), ErrorKind::NotGranted, "stat {p}");
        assert_eq!(refused(fileio::write_atomic(&p, "X")), ErrorKind::NotGranted, "write {p}");
        assert_eq!(refused(fileio::watch(&p, Box::new(|_| {}))), ErrorKind::NotGranted, "watch {p}");
        assert_eq!(refused(fileio::list_siblings(&p)), ErrorKind::NotGranted, "siblings {p}");
        assert_eq!(refused(fileio::write_sibling(&p, "PAGE-ONE-FORMAT.md", "X")), ErrorKind::NotGranted);
        assert_eq!(refused(fileio::snapshot_list(&p)), ErrorKind::NotGranted);
        assert_eq!(refused(fileio::snapshot_write(&p, 1, "X")), ErrorKind::NotGranted);
        assert_eq!(refused(fileio::snapshot_remove(&p, 1)), ErrorKind::NotGranted);
    }

    // Sibling names other than the allowed ones are refused.
    for bad in ["notes.txt", "mine.recovered-x.fountain", "other.recovered-1.fountain", "../x.md", "sub/PAGE-ONE-FORMAT.md"] {
        assert_eq!(refused(fileio::write_sibling(&s(&script), bad, "X")), ErrorKind::InvalidName, "{bad}");
    }

    // App-data names must be plain file names.
    for bad in ["../x", "..", ".", "a/b", "a\\b", ""] {
        assert_eq!(refused(fileio::appdata_write(AppDataArea::Settings, bad, "X")), ErrorKind::InvalidName, "{bad:?}");
        assert_eq!(refused(fileio::appdata_read(AppDataArea::Log, bad)), ErrorKind::InvalidName, "{bad:?}");
    }

    // A symlink inside the granted folder that resolves outside it.
    #[cfg(unix)]
    {
        let link = inside.join("link.fountain");
        std::os::unix::fs::symlink(&outside, &link).unwrap();
        let before_link = listing(&d);
        assert_eq!(refused(fileio::read(&s(&link))), ErrorKind::NotGranted);
        assert_eq!(refused(fileio::write_atomic(&s(&link), "X")), ErrorKind::NotGranted);
        assert_eq!(refused(fileio::grant_recent(&s(&link))), ErrorKind::NotGranted);
        assert_eq!(listing(&d), before_link);
        std::fs::remove_file(&link).unwrap();
    }

    // Nothing was read into the app or written: both folders are byte-identical, the secret unchanged.
    assert_eq!((listing(&d), listing(&inside)), before);
    assert_eq!(std::fs::read_to_string(&outside).unwrap(), "SECRET");
    assert_eq!(std::fs::read_to_string(&script).unwrap(), "MINE\n");
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_the_recent_list_cannot_be_written_through_appdata() {
    let d = dir("ac2-recent");
    let outside = d.join("secret.txt");
    std::fs::write(&outside, "SECRET").unwrap();
    let before = listing(&d);
    let line = format!("{}\n", s(&outside));

    // The interface writes its own "recent list" (every spelling a case-insensitive or Windows file
    // system could map to the native file), then asks for a recent grant of the outside path.
    for name in ["recent-scripts.txt", "RECENT-SCRIPTS.TXT", "recent-scripts.txt.", "recent-scripts.txt "] {
        let _ = fileio::appdata_write(AppDataArea::Settings, name, &line);
        assert!(!fileio::recent_list().unwrap().contains(&s(&outside)), "{name:?} reached the native recent list");
        assert_eq!(refused(fileio::grant_recent(&s(&outside))), ErrorKind::NotGranted, "{name:?}");
        assert_eq!(refused(fileio::read(&s(&outside))), ErrorKind::NotGranted, "{name:?}");
        assert_eq!(refused(fileio::write_atomic(&s(&outside), "X")), ErrorKind::NotGranted, "{name:?}");
        let _ = fileio::appdata_remove(AppDataArea::Settings, name);
    }

    // Nothing was read into the app or written.
    assert_eq!(listing(&d), before);
    assert_eq!(std::fs::read_to_string(&outside).unwrap(), "SECRET");
}
