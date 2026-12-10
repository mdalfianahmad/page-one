//! US-071: safe saving.
mod common;
use common::*;
use fileio::ErrorKind;
use std::sync::Arc;
use std::time::Duration;

fn granted(tag: &str, text: &str) -> (std::path::PathBuf, String) {
    let d = dir(tag);
    let p = d.join("script.fountain");
    std::fs::write(&p, text).unwrap();
    let path = fileio::grant_script(&s(&p)).unwrap();
    (d, path)
}

// @covers US-071-AC1
#[test]
fn us_071_ac1_save_writes_a_temp_file_in_the_same_folder_then_replaces_in_one_step() {
    let (d, path) = granted("ac1", "OLD\n");
    let target = d.join("script.fountain");
    let temp = d.join(".script.fountain.page-one-tmp");

    // While a save is held between "temp written and flushed" and "replace", the target is untouched
    // and the full new text sits in the temp file in the same folder.
    fileio::testing::delay_before_replace(&path, Duration::from_millis(400));
    let p2 = path.clone();
    let t = std::thread::spawn(move || fileio::write_atomic(&p2, "NEW TEXT\n"));
    let mut seen_temp = false;
    for _ in 0..200 {
        if std::fs::read_to_string(&temp).map(|t| t == "NEW TEXT\n").unwrap_or(false) {
            seen_temp = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    assert!(seen_temp, "the new text is written to the temp file in the same folder first");
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "OLD\n", "the target is not written in place");
    t.join().unwrap().unwrap();
    fileio::testing::delay_before_replace(&path, Duration::ZERO);

    // After the save: the target holds the new text and the temp file is gone (it was renamed over the target).
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "NEW TEXT\n");
    assert!(!temp.exists());
    assert_eq!(listing(&d).len(), 1);
    #[cfg(unix)]
    {
        // Replaced in one step: the target is a new file (the renamed temp), not the old one rewritten.
        use std::os::unix::fs::MetadataExt;
        let ino_before = std::fs::metadata(&target).unwrap().ino();
        fileio::write_atomic(&path, "NEWER\n").unwrap();
        assert_ne!(std::fs::metadata(&target).unwrap().ino(), ino_before);
    }
}

// @covers US-071-AC3
#[test]
fn us_071_ac3_read_only_file_fails_with_os_error_text_and_path_nothing_changes_and_retry_succeeds() {
    let (d, path) = granted("ac3", "KEEP\n");
    let target = d.join("script.fountain");
    let mut perm = std::fs::metadata(&target).unwrap().permissions();
    perm.set_readonly(true);
    std::fs::set_permissions(&target, perm.clone()).unwrap();
    let before = listing(&d);

    let err = fileio::write_atomic(&path, "LOST?\n").unwrap_err();
    assert_eq!(err.kind, ErrorKind::Permission);
    assert_eq!(err.path.as_deref(), Some(path.as_str()), "the error names the path");
    let os_text = std::io::Error::from_raw_os_error(if cfg!(windows) { 5 } else { 13 }).to_string();
    assert_eq!(err.message, os_text, "the message is the operating system's error text");
    assert_eq!(listing(&d), before, "the file is unchanged and no temp file is left behind");

    // The document text is not consumed by the failure: a later retry with the same text succeeds
    // once the file is writable again (the app retries every SAVE_RETRY_MS).
    #[allow(clippy::permissions_set_readonly_false)]
    perm.set_readonly(false);
    std::fs::set_permissions(&target, perm).unwrap();
    fileio::write_atomic(&path, "LOST?\n").unwrap();
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "LOST?\n");
}

// @covers US-071-AC3
#[test]
fn us_071_ac3_disk_full_maps_to_disk_full_with_os_text() {
    let code = if cfg!(windows) { 112 } else { 28 };
    let e = fileio::testing::map_io_error(std::io::Error::from_raw_os_error(code), "/x/script.fountain");
    assert_eq!(e.kind, ErrorKind::DiskFull);
    assert_eq!(e.message, std::io::Error::from_raw_os_error(code).to_string());
    assert_eq!(e.path.as_deref(), Some("/x/script.fountain"));
}

// @covers US-071-AC4
#[test]
fn us_071_ac4_saves_never_overlap_and_changes_during_a_save_cause_exactly_one_further_save() {
    // Deterministic: save 1 is held at a gate (after the temp file is flushed, before the replace)
    // until every later change has been registered as waiting. No wall-clock spacing is assumed.
    let (d, path) = granted("ac4", "V0\n");
    let target = d.join("script.fountain");
    let base = fileio::testing::replaces(&path);
    fileio::testing::hold_before_replace(&path, true);

    // Save 1 starts and is held mid-save.
    let p = path.clone();
    let first = std::thread::spawn(move || fileio::write_atomic(&p, "V1\n"));
    fileio::testing::wait_until_held(&path, 1);
    assert_eq!(fileio::testing::in_flight(&path), 1);

    // Five changes arrive during save 1, in order; each is registered before the next is sent.
    let path = Arc::new(path);
    let waiters: Vec<_> = (2..=6)
        .map(|i| {
            let p = Arc::clone(&path);
            let h = std::thread::spawn(move || fileio::write_atomic(&p, &format!("V{i}\n")));
            fileio::testing::wait_until_waiting(&path, i - 1);
            h
        })
        .collect();
    assert_eq!(fileio::testing::in_flight(&path), 1, "the later saves do not start while save 1 runs");
    assert_eq!(fileio::testing::replaces(&path) - base, 0, "save 1 is still held");
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "V0\n");

    fileio::testing::hold_before_replace(&path, false);
    first.join().unwrap().unwrap();
    for w in waiters {
        w.join().unwrap().unwrap();
    }

    assert_eq!(fileio::testing::max_in_flight(&path), 1, "two saves never ran at once");
    assert_eq!(fileio::testing::replaces(&path) - base, 2, "save 1 plus exactly one further save");
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "V6\n", "the further save carries the latest change");
}

// @covers US-071-AC4
#[test]
fn us_071_ac4_concurrent_saves_from_many_threads_always_leave_one_complete_version() {
    let (d, path) = granted("ac4b", "start\n");
    let texts: Vec<String> = (0..8).map(|i| format!("{}\n", i.to_string().repeat(50_000))).collect();
    let hs: Vec<_> = texts
        .iter()
        .cloned()
        .map(|t| {
            let p = path.clone();
            std::thread::spawn(move || {
                for _ in 0..10 {
                    fileio::write_atomic(&p, &t).unwrap();
                }
            })
        })
        .collect();
    for h in hs {
        h.join().unwrap();
    }
    let got = std::fs::read_to_string(d.join("script.fountain")).unwrap();
    assert!(texts.contains(&got));
    assert_eq!(fileio::testing::max_in_flight(&path), 1);
    assert_eq!(listing(&d).len(), 1, "no temp file left behind");
}

// @covers US-071-AC5
#[test]
fn us_071_ac5_replace_blocked_briefly_retries_up_to_5_times_50ms_apart_then_busy() {
    let (d, path) = granted("ac5", "OLD\n");
    let target = d.join("script.fountain");

    // The replace step fails while another program holds the file, then succeeds: retried, no error.
    fileio::testing::fail_replaces(&path, 3);
    fileio::write_atomic(&path, "NEW\n").unwrap();
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "NEW\n");
    let gaps = fileio::testing::last_replace_attempt_gaps(&path);
    assert_eq!(gaps.len(), 3);
    assert!(gaps.iter().all(|g| *g >= Duration::from_millis(50)), "{gaps:?}");

    // Held for longer than 5 retries: `busy`, the target unchanged, no temp file left.
    fileio::testing::fail_replaces(&path, 6);
    let before = listing(&d);
    let e = fileio::write_atomic(&path, "LATER\n").unwrap_err();
    assert_eq!(e.kind, ErrorKind::Busy);
    assert_eq!(e.path.as_deref(), Some(path.as_str()));
    assert_eq!(fileio::testing::last_replace_attempt_gaps(&path).len(), 5, "1 attempt + 5 retries");
    assert_eq!(listing(&d), before);
}

// @covers US-071-AC5
#[cfg(windows)]
#[test]
fn us_071_ac5_windows_real_sharing_violation_is_retried() {
    use std::os::windows::fs::OpenOptionsExt;
    let (d, path) = granted("ac5w", "OLD\n");
    let target = d.join("script.fountain");
    // Another program opens the file with no sharing (so it can be neither replaced nor deleted).
    let holder = std::fs::OpenOptions::new().read(true).share_mode(0).open(&target).unwrap();
    let t = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(120));
        drop(holder);
    });
    fileio::write_atomic(&path, "NEW\n").unwrap();
    t.join().unwrap();
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "NEW\n");

    let holder = std::fs::OpenOptions::new().read(true).share_mode(0).open(&target).unwrap();
    let e = fileio::write_atomic(&path, "LATER\n").unwrap_err();
    drop(holder);
    assert_eq!(e.kind, ErrorKind::Busy);
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "NEW\n");
}
