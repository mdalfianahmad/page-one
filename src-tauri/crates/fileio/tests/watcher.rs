//! The watcher follows the path across in-place write, temp-and-rename, and delete-and-recreate.
mod common;
use common::*;
use fileio::{FileEvent, FileEventKind};
use std::sync::mpsc;
use std::time::Duration;

fn wait_for(rx: &mpsc::Receiver<FileEvent>, kinds: &[FileEventKind]) -> FileEvent {
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    loop {
        let left = deadline.saturating_duration_since(std::time::Instant::now());
        let e = rx.recv_timeout(left).unwrap_or_else(|_| panic!("no {kinds:?} event"));
        if kinds.contains(&e.kind) {
            return e;
        }
    }
}

fn drain(rx: &mpsc::Receiver<FileEvent>) {
    std::thread::sleep(Duration::from_millis(150));
    while rx.try_recv().is_ok() {}
}

#[test]
fn watcher_follows_the_path_across_in_place_write_rename_and_recreate() {
    use FileEventKind::*;
    let d = dir("watch");
    let p = d.join("w.fountain");
    std::fs::write(&p, "A\n").unwrap();
    let path = fileio::grant_script(&s(&p)).unwrap();
    let (tx, rx) = mpsc::channel();
    let tx = std::sync::Mutex::new(tx);
    let id = fileio::watch(&path, Box::new(move |e| { let _ = tx.lock().unwrap().send(e); })).unwrap();
    drain(&rx);

    std::fs::write(&p, "A longer in-place write\n").unwrap();
    assert_eq!(wait_for(&rx, &[Modify]).path, path);
    drain(&rx);

    let tmp = d.join("tmp-other-tool");
    std::fs::write(&tmp, "written by another tool via rename\n").unwrap();
    std::fs::rename(&tmp, &p).unwrap();
    assert_eq!(wait_for(&rx, &[Rename, Modify]).path, path);
    drain(&rx);

    std::fs::remove_file(&p).unwrap();
    assert_eq!(wait_for(&rx, &[Remove]).path, path);
    std::fs::write(&p, "back\n").unwrap();
    assert_eq!(wait_for(&rx, &[Create]).path, path);
    drain(&rx);

    fileio::unwatch(id).unwrap();
    std::thread::sleep(Duration::from_millis(100));
    while rx.try_recv().is_ok() {}
    std::fs::write(&p, "after unwatch, much longer\n").unwrap();
    assert!(rx.recv_timeout(Duration::from_millis(300)).is_err(), "no events after unwatch");
}
