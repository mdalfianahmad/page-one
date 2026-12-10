//! US-079-AC2: `appdata_*` acts only on regular files directly in the settings or log folder. It
//! never touches a folder or a symlink, and never names one of the app's own folders (`native`,
//! `snapshots`, the log folder), so the interface cannot forge or move the native recent list.
//! This binary uses a layout where the log and snapshots folders are inside the settings folder
//! (the shape of the old Linux layout), the worst case for folder-moving tricks.
mod common;
use common::{listing, s};
use fileio::{AppDataArea, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock};

static ROOT: OnceLock<PathBuf> = OnceLock::new();
static NEXT: AtomicU32 = AtomicU32::new(0);
static SERIAL: Mutex<()> = Mutex::new(());

fn root() -> &'static Path {
    ROOT.get_or_init(|| {
        let p = std::env::temp_dir().join(format!("page-one-confine-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(&p).unwrap();
        let p = std::fs::canonicalize(&p).unwrap();
        let p = PathBuf::from(p.to_string_lossy().trim_start_matches(r"\\?\").to_string());
        let settings = p.join("settings");
        std::fs::create_dir_all(&settings).unwrap();
        fileio::init(fileio::Folders {
            settings: s(&settings),
            snapshots: s(&settings.join("snapshots")),
            log: s(&settings.join("logs")),
        });
        p
    })
}

/// The tests share one settings folder, so they run one at a time.
fn serial() -> MutexGuard<'static, ()> {
    SERIAL.lock().unwrap_or_else(|p| p.into_inner())
}

fn settings() -> PathBuf {
    root().join("settings")
}

fn dir(tag: &str) -> PathBuf {
    let d = root().join(format!("{tag}-{}", NEXT.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn refused<T: std::fmt::Debug>(r: fileio::Result<T>) -> ErrorKind {
    match r {
        Err(e) => e.kind,
        Ok(v) => panic!("expected a refusal, got {v:?}"),
    }
}

/// A legitimate script grant (as a dialog would make), a snapshot of it, and one log line: the
/// native folder, the snapshots folder, and the log folder all exist inside the settings folder.
fn app_with_one_script(tag: &str) -> (PathBuf, PathBuf) {
    let d = dir(tag);
    let script = d.join("mine.fountain");
    std::fs::write(&script, "MINE\n").unwrap();
    fileio::grant_script(&s(&script)).unwrap();
    fileio::snapshot_write(&s(&script), 1, "SNAP\n").unwrap();
    fileio::appdata_append(AppDataArea::Log, "app.log", "started\n").unwrap();
    let outside = d.join("secret.txt");
    std::fs::write(&outside, "SECRET").unwrap();
    (script, outside)
}

/// Every entry under a folder, recursively, with file contents.
fn tree(d: &Path) -> Vec<(String, Vec<u8>)> {
    let mut out = Vec::new();
    for (name, bytes) in listing(d) {
        let p = d.join(&name);
        let m = std::fs::symlink_metadata(&p).unwrap();
        if m.is_dir() {
            out.push((format!("{name}/"), Vec::new()));
            out.extend(tree(&p).into_iter().map(|(n, b)| (format!("{name}/{n}"), b)));
        } else {
            out.push((name, bytes));
        }
    }
    out
}

fn assert_outside_unreachable(outside: &Path) {
    let o = s(outside);
    assert!(!fileio::recent_list().unwrap().contains(&o), "the outside path reached the native recent list");
    assert_eq!(refused(fileio::grant_recent(&o)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::read(&o)), ErrorKind::NotGranted);
    assert_eq!(refused(fileio::write_atomic(&o, "X")), ErrorKind::NotGranted);
    assert_eq!(std::fs::read_to_string(outside).unwrap(), "SECRET");
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_a_log_folder_holding_a_forged_list_cannot_be_renamed_into_native() {
    let _g = serial();
    let (script, outside) = app_with_one_script("ac2-swap");
    let before = tree(&settings());
    let forged = format!("{}\n", s(&outside));

    // The sequence from the review: forge a list in the log folder, move the real native folder
    // away, move the log folder into its place, then ask for a recent grant of the outside path.
    assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, "native", "old")), ErrorKind::InvalidName);
    let _ = fileio::appdata_write(AppDataArea::Log, "recent-scripts.txt", &forged);
    assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, "logs", "native")), ErrorKind::InvalidName);
    assert_outside_unreachable(&outside);
    let _ = fileio::appdata_remove(AppDataArea::Log, "recent-scripts.txt");

    // The native list, snapshots, and log are where they were, unchanged.
    assert_eq!(tree(&settings()), before);
    assert_eq!(fileio::recent_list().unwrap().first(), Some(&s(&script)));
    assert_eq!(fileio::snapshot_list(&s(&script)).unwrap().len(), 1);
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_appdata_refuses_the_app_folder_names_as_source_or_target() {
    let _g = serial();
    let (script, outside) = app_with_one_script("ac2-reserved");
    fileio::appdata_write(AppDataArea::Settings, "prefs.json", "{}").unwrap();
    let before = tree(&settings());

    // Every spelling a case-insensitive or Windows file system maps to an app folder.
    let reserved = ["native", "NATIVE", "Native", "native.", "snapshots", "SnapShots", "snapshots.", "logs", "LOGS", "logs."];
    for area in [AppDataArea::Settings, AppDataArea::Log] {
        for name in reserved {
            let what = format!("{area:?} {name:?}");
            assert_eq!(refused(fileio::appdata_read(area, name)), ErrorKind::InvalidName, "read {what}");
            assert_eq!(refused(fileio::appdata_write(area, name, "x")), ErrorKind::InvalidName, "write {what}");
            assert_eq!(refused(fileio::appdata_append(area, name, "x")), ErrorKind::InvalidName, "append {what}");
            assert_eq!(refused(fileio::appdata_size(area, name)), ErrorKind::InvalidName, "size {what}");
            assert_eq!(refused(fileio::appdata_remove(area, name)), ErrorKind::InvalidName, "remove {what}");
            assert_eq!(refused(fileio::appdata_rename(area, name, "moved")), ErrorKind::InvalidName, "rename from {what}");
            assert_eq!(refused(fileio::appdata_rename(area, "prefs.json", name)), ErrorKind::InvalidName, "rename to {what}");
        }
    }

    // Nothing moved, nothing was wiped, nothing was written.
    assert_eq!(tree(&settings()), before);
    assert_eq!(fileio::recent_list().unwrap().first(), Some(&s(&script)));
    assert_eq!(fileio::snapshot_list(&s(&script)).unwrap().len(), 1);
    assert_outside_unreachable(&outside);
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_appdata_never_acts_on_a_folder() {
    let _g = serial();
    let (_script, outside) = app_with_one_script("ac2-folder");
    // A folder appdata did not make (any name, not only the reserved ones).
    let other = settings().join("some-folder");
    std::fs::create_dir_all(&other).unwrap();
    std::fs::write(other.join("recent-scripts.txt"), format!("{}\n", s(&outside))).unwrap();
    fileio::appdata_write(AppDataArea::Settings, "prefs.json", "{}").unwrap();
    let before = tree(&settings());

    let name = "some-folder";
    assert_eq!(refused(fileio::appdata_read(AppDataArea::Settings, name)), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_write(AppDataArea::Settings, name, "x")), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_append(AppDataArea::Settings, name, "x")), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_size(AppDataArea::Settings, name)), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_remove(AppDataArea::Settings, name)), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, name, "elsewhere")), ErrorKind::InvalidName);
    assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, "prefs.json", name)), ErrorKind::InvalidName);

    assert_eq!(tree(&settings()), before);
    std::fs::remove_dir_all(&other).unwrap();
    assert_outside_unreachable(&outside);
}

// @covers US-079-AC2
#[cfg(unix)]
#[test]
fn us_079_ac2_appdata_never_follows_or_moves_a_symlink() {
    use std::os::unix::fs::symlink;
    let _g = serial();
    let (script, outside) = app_with_one_script("ac2-symlink");
    let outside_dir = outside.parent().unwrap().join("outside-dir");
    std::fs::create_dir_all(&outside_dir).unwrap();
    std::fs::write(outside_dir.join("recent-scripts.txt"), format!("{}\n", s(&outside))).unwrap();
    // Links in the settings folder to a file outside, a folder outside, and the native folder.
    symlink(&outside, settings().join("to-file")).unwrap();
    symlink(&outside_dir, settings().join("to-dir")).unwrap();
    symlink(settings().join("native"), settings().join("to-native")).unwrap();
    fileio::appdata_write(AppDataArea::Settings, "prefs.json", "{}").unwrap();
    let before = tree(&settings());
    let outside_before = tree(&outside_dir);

    for name in ["to-file", "to-dir", "to-native"] {
        assert_eq!(refused(fileio::appdata_read(AppDataArea::Settings, name)), ErrorKind::InvalidName, "read {name}");
        assert_eq!(refused(fileio::appdata_write(AppDataArea::Settings, name, "x")), ErrorKind::InvalidName, "write {name}");
        assert_eq!(refused(fileio::appdata_append(AppDataArea::Settings, name, "x")), ErrorKind::InvalidName, "append {name}");
        assert_eq!(refused(fileio::appdata_size(AppDataArea::Settings, name)), ErrorKind::InvalidName, "size {name}");
        assert_eq!(refused(fileio::appdata_remove(AppDataArea::Settings, name)), ErrorKind::InvalidName, "remove {name}");
        assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, name, "moved")), ErrorKind::InvalidName, "rename from {name}");
        assert_eq!(refused(fileio::appdata_rename(AppDataArea::Settings, "prefs.json", name)), ErrorKind::InvalidName, "rename to {name}");
    }
    assert_eq!(tree(&settings()), before);
    assert_eq!(tree(&outside_dir), outside_before);
    assert_eq!(fileio::recent_list().unwrap().first(), Some(&s(&script)));
    assert_outside_unreachable(&outside);

    for name in ["to-file", "to-dir", "to-native"] {
        std::fs::remove_file(settings().join(name)).unwrap();
    }
}

// @covers US-079-AC2
#[cfg(unix)]
#[test]
fn us_079_ac2_a_native_folder_replaced_by_a_symlink_grants_nothing() {
    use std::os::unix::fs::symlink;
    let _g = serial();
    let (_script, outside) = app_with_one_script("ac2-native-link");
    // Something other than the app swaps the native folder for a link to a forged list.
    let forged = outside.parent().unwrap().join("forged");
    std::fs::create_dir_all(&forged).unwrap();
    std::fs::write(forged.join("recent-scripts.txt"), format!("{}\n", s(&outside))).unwrap();
    let native = settings().join("native");
    let kept = settings().join("native-kept");
    std::fs::rename(&native, &kept).unwrap();
    symlink(&forged, &native).unwrap();

    assert_outside_unreachable(&outside);
    assert_eq!(std::fs::read_to_string(forged.join("recent-scripts.txt")).unwrap(), format!("{}\n", s(&outside)));

    std::fs::remove_file(&native).unwrap();
    std::fs::rename(&kept, &native).unwrap();
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_plain_files_still_work() {
    let _g = serial();
    let _ = root();
    fileio::appdata_write(AppDataArea::Settings, "a.json", "1").unwrap();
    fileio::appdata_append(AppDataArea::Settings, "a.json", "2").unwrap();
    assert_eq!(fileio::appdata_read(AppDataArea::Settings, "a.json").unwrap().as_deref(), Some("12"));
    assert_eq!(fileio::appdata_size(AppDataArea::Settings, "a.json").unwrap(), 2);
    fileio::appdata_rename(AppDataArea::Settings, "a.json", "b.json").unwrap();
    assert_eq!(fileio::appdata_read(AppDataArea::Settings, "a.json").unwrap(), None);
    fileio::appdata_rename(AppDataArea::Settings, "missing.json", "c.json").unwrap();
    fileio::appdata_remove(AppDataArea::Settings, "b.json").unwrap();
    fileio::appdata_remove(AppDataArea::Settings, "b.json").unwrap();
    assert_eq!(fileio::appdata_size(AppDataArea::Settings, "b.json").unwrap(), 0);
}

// @covers US-079-AC2
#[test]
fn us_079_ac2_no_layout_puts_the_log_folder_inside_the_settings_folder() {
    let env = |k: &str| match k {
        "HOME" => Some("/home/u".to_string()),
        "APPDATA" => Some(r"C:\Users\u\AppData\Roaming".to_string()),
        "LOCALAPPDATA" => Some(r"C:\Users\u\AppData\Local".to_string()),
        _ => None,
    };
    for platform in [fileio::Platform::MacOs, fileio::Platform::Windows, fileio::Platform::Linux] {
        let f = fileio::resolve_folders(platform, env).unwrap();
        let inside = |a: &str, b: &str| a.to_lowercase().starts_with(&format!("{}{}", b.to_lowercase(), if platform == fileio::Platform::Windows { '\\' } else { '/' }));
        assert!(!inside(&f.log, &f.settings), "{platform:?}: log {} is inside settings {}", f.log, f.settings);
        assert!(!inside(&f.settings, &f.log), "{platform:?}: settings inside log");
    }
}
