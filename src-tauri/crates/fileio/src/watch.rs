//! The watcher: polls the path every 20 ms and reports what changed. Polling a path (not a file
//! handle) follows it across in-place writes, temp-and-rename, and delete-and-recreate. No
//! settling or debouncing here; that is sync logic (US-097-AC10).

use crate::{EventSink, FileEvent, FileEventKind};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};

const POLL: Duration = Duration::from_millis(20);

#[derive(PartialEq, Eq, Clone, Copy)]
struct Sig {
    id: (u64, u64),
    len: u64,
    mtime: Option<SystemTime>,
}

fn sig(p: &PathBuf) -> Option<Sig> {
    let m = std::fs::metadata(p).ok()?;
    #[cfg(unix)]
    let id = {
        use std::os::unix::fs::MetadataExt;
        (m.dev(), m.ino())
    };
    #[cfg(windows)]
    let id = {
        use std::os::windows::fs::MetadataExt;
        (m.creation_time(), 0)
    };
    #[cfg(not(any(unix, windows)))]
    let id = (0, 0);
    Some(Sig { id, len: m.len(), mtime: m.modified().ok() })
}

fn watches() -> &'static Mutex<HashMap<u32, Arc<AtomicBool>>> {
    static W: OnceLock<Mutex<HashMap<u32, Arc<AtomicBool>>>> = OnceLock::new();
    W.get_or_init(Default::default)
}

pub(crate) fn start(path: PathBuf, shown: String, on_event: EventSink) -> u32 {
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let id = NEXT.fetch_add(1, Ordering::SeqCst);
    let stop = Arc::new(AtomicBool::new(false));
    watches().lock().unwrap_or_else(|p| p.into_inner()).insert(id, Arc::clone(&stop));
    std::thread::spawn(move || {
        let mut last = sig(&path);
        while !stop.load(Ordering::SeqCst) {
            std::thread::sleep(POLL);
            if stop.load(Ordering::SeqCst) {
                break;
            }
            let now = sig(&path);
            let kind = match (last, now) {
                (None, Some(_)) => Some(FileEventKind::Create),
                (Some(_), None) => Some(FileEventKind::Remove),
                (Some(a), Some(b)) if a.id != b.id => Some(FileEventKind::Rename),
                (Some(a), Some(b)) if a != b => Some(FileEventKind::Modify),
                _ => None,
            };
            last = now;
            if let Some(kind) = kind {
                on_event(FileEvent { path: shown.clone(), kind });
            }
        }
    });
    id
}

pub(crate) fn stop(id: u32) {
    if let Some(flag) = watches().lock().unwrap_or_else(|p| p.into_inner()).remove(&id) {
        flag.store(true, Ordering::SeqCst);
    }
}
