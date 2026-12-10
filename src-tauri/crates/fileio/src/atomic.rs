//! Safe saving (US-071). A save writes `.<name>.page-one-tmp` in the same folder, flushes it to
//! disk, then renames it over the target in one step; the target is never opened for writing.
//! Saves to one path are single-flight: while one runs, later requests wait, and only the newest
//! text is written in exactly one further save. A replace that fails because another program
//! briefly holds the file is retried 5 times, 50 ms apart, then reported as `busy`.

use crate::access::{display, temp_name};
use crate::{ErrorKind, FileError, Result};
use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

pub(crate) const REPLACE_RETRIES: u32 = 5;
pub(crate) const REPLACE_RETRY_GAP: Duration = Duration::from_millis(50);

/// Maps an OS error to the webview error shape: the OS's own text and the path.
pub(crate) fn map_io_error(e: std::io::Error, path: &str) -> FileError {
    let disk_full = match e.raw_os_error() {
        Some(c) if cfg!(windows) => c == 112 || c == 39, // ERROR_DISK_FULL, ERROR_HANDLE_DISK_FULL
        Some(c) if cfg!(target_os = "macos") => c == 28 || c == 69, // ENOSPC, EDQUOT
        Some(c) => c == 28 || c == 122,                  // ENOSPC, EDQUOT (Linux)
        None => false,
    };
    let kind = if disk_full {
        ErrorKind::DiskFull
    } else {
        match e.kind() {
            std::io::ErrorKind::NotFound => ErrorKind::NotFound,
            std::io::ErrorKind::PermissionDenied => ErrorKind::Permission,
            _ if e.raw_os_error() == Some(30) && !cfg!(windows) => ErrorKind::Permission, // EROFS
            _ => ErrorKind::Io,
        }
    };
    FileError::new(kind, e.to_string(), Some(path))
}

/// Another program briefly holds the file: Windows sharing/lock violations and access denied
/// during a replace; EBUSY/ETXTBSY elsewhere.
fn is_busy(e: &std::io::Error) -> bool {
    match e.raw_os_error() {
        Some(c) if cfg!(windows) => c == 5 || c == 32 || c == 33,
        Some(c) => c == 16 || c == 26,
        None => false,
    }
}

fn busy_error() -> std::io::Error {
    std::io::Error::from_raw_os_error(if cfg!(windows) { 32 } else { 16 })
}

fn read_only_error() -> std::io::Error {
    std::io::Error::from_raw_os_error(if cfg!(windows) { 5 } else { 13 })
}

// ---- test controls -----------------------------------------------------------------

#[derive(Default)]
struct Probe {
    delay: Duration,
    fail_replaces: u32,
    gaps: Vec<Duration>,
    replaces: u64,
    in_flight: u32,
    max_in_flight: u32,
    /// While set, every save to the path waits after the temp file is flushed, before the replace.
    hold: bool,
    /// Saves currently waiting at that gate.
    held: u32,
    /// Save requests waiting for the running save to finish (single flight).
    waiting: u32,
}

fn probes() -> &'static Mutex<HashMap<String, Probe>> {
    static P: OnceLock<Mutex<HashMap<String, Probe>>> = OnceLock::new();
    P.get_or_init(Default::default)
}

/// Signalled whenever a probe changes, so tests can wait for a state instead of sleeping.
fn probe_changed() -> &'static Condvar {
    static C: OnceLock<Condvar> = OnceLock::new();
    C.get_or_init(Condvar::new)
}

fn probe<R>(key: &str, f: impl FnOnce(&mut Probe) -> R) -> R {
    let mut m = probes().lock().unwrap_or_else(|p| p.into_inner());
    let r = f(m.entry(key.to_string()).or_default());
    probe_changed().notify_all();
    r
}

/// Blocks until `done` holds for the probe of `key`. With `limit`, panics once it passes (a hang
/// guard for tests, not a timing assumption).
fn probe_wait(key: &str, limit: Option<Duration>, what: &str, done: impl Fn(&Probe) -> bool) {
    let deadline = limit.map(|l| Instant::now() + l);
    let mut m = probes().lock().unwrap_or_else(|p| p.into_inner());
    while !done(m.entry(key.to_string()).or_default()) {
        m = match deadline {
            None => probe_changed().wait(m).unwrap_or_else(|p| p.into_inner()),
            Some(d) => {
                let left = d.saturating_duration_since(Instant::now());
                assert!(!left.is_zero(), "timed out waiting until {what}");
                probe_changed().wait_timeout(m, left).unwrap_or_else(|p| p.into_inner()).0
            }
        };
    }
}

pub mod testing {
    use super::{probe, probe_wait};
    use std::time::Duration;
    const HANG_GUARD: Duration = Duration::from_secs(30);
    /// While `on`, every save to `path` waits at a gate after the temp file is flushed, before the
    /// replace. Turning it off releases the waiting saves.
    pub fn hold_before_replace(path: &str, on: bool) {
        probe(path, |p| p.hold = on);
    }
    /// Blocks until `n` saves to `path` are waiting at the `hold_before_replace` gate.
    pub fn wait_until_held(path: &str, n: u32) {
        probe_wait(path, Some(HANG_GUARD), "saves are held", |p| p.held == n);
    }
    /// Blocks until `n` save requests to `path` are waiting for the running save to finish.
    pub fn wait_until_waiting(path: &str, n: u32) {
        probe_wait(path, Some(HANG_GUARD), "save requests are waiting", |p| p.waiting == n);
    }
    /// Holds every save to `path` for `d` after the temp file is flushed, before the replace.
    pub fn delay_before_replace(path: &str, d: Duration) {
        probe(path, |p| p.delay = d);
    }
    /// The next `n` replace attempts on `path` fail as if another program held the file.
    pub fn fail_replaces(path: &str, n: u32) {
        probe(path, |p| p.fail_replaces = n);
    }
    pub fn last_replace_attempt_gaps(path: &str) -> Vec<Duration> {
        probe(path, |p| p.gaps.clone())
    }
    pub fn replaces(path: &str) -> u64 {
        probe(path, |p| p.replaces)
    }
    pub fn in_flight(path: &str) -> u32 {
        probe(path, |p| p.in_flight)
    }
    pub fn max_in_flight(path: &str) -> u32 {
        probe(path, |p| p.max_in_flight)
    }
}

// ---- one save ----------------------------------------------------------------------

/// Temp file, flush, replace in one step. On any failure the temp file is removed and the target
/// is exactly as it was.
pub(crate) fn save_once(target: &Path, shown: &str, text: &[u8]) -> Result<()> {
    probe(shown, |p| {
        p.in_flight += 1;
        p.max_in_flight = p.max_in_flight.max(p.in_flight);
    });
    let r = save_inner(target, shown, text);
    probe(shown, |p| p.in_flight -= 1);
    r
}

fn save_inner(target: &Path, shown: &str, text: &[u8]) -> Result<()> {
    let name = target.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let dir = target.parent().ok_or_else(|| FileError::new(ErrorKind::InvalidName, "no folder", Some(shown)))?;
    // A read-only script is refused with the OS's own text, as Windows would refuse the replace.
    if let Ok(m) = std::fs::metadata(target) {
        if m.permissions().readonly() {
            return Err(map_io_error(read_only_error(), shown));
        }
    }
    let tmp = dir.join(temp_name(&name));
    let written = (|| -> std::io::Result<()> {
        let mut f = std::fs::OpenOptions::new().write(true).create(true).truncate(true).open(&tmp)?;
        f.write_all(text)?;
        f.sync_all()
    })();
    if let Err(e) = written {
        let _ = std::fs::remove_file(&tmp);
        return Err(map_io_error(e, shown));
    }
    let delay = probe(shown, |p| p.delay);
    if !delay.is_zero() {
        std::thread::sleep(delay);
    }
    probe(shown, |p| p.held += 1);
    probe_wait(shown, None, "the save is released", |p| !p.hold);
    probe(shown, |p| p.held -= 1);
    replace_with_retry(&tmp, target, shown).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })?;
    #[cfg(unix)]
    if let Ok(d) = std::fs::File::open(dir) {
        let _ = d.sync_all(); // make the rename itself durable
    }
    probe(shown, |p| p.replaces += 1);
    Ok(())
}

fn replace_with_retry(tmp: &Path, target: &Path, shown: &str) -> Result<()> {
    let mut attempts: Vec<Instant> = Vec::new();
    let result = loop {
        attempts.push(Instant::now());
        let injected = probe(shown, |p| {
            if p.fail_replaces > 0 {
                p.fail_replaces -= 1;
                true
            } else {
                false
            }
        });
        let r = if injected { Err(busy_error()) } else { std::fs::rename(tmp, target) };
        match r {
            Ok(()) => break Ok(()),
            Err(e) if is_busy(&e) => {
                if attempts.len() as u32 > REPLACE_RETRIES {
                    break Err(FileError::new(ErrorKind::Busy, e.to_string(), Some(shown)));
                }
                std::thread::sleep(REPLACE_RETRY_GAP);
            }
            Err(e) => break Err(map_io_error(e, shown)),
        }
    };
    let gaps = attempts.windows(2).map(|w| w[1] - w[0]).collect();
    probe(shown, |p| p.gaps = gaps);
    result
}

// ---- single flight -----------------------------------------------------------------

#[derive(Default)]
struct Slot {
    running: bool,
    next_gen: u64,
    done_gen: u64,
    pending: Option<(u64, String)>,
    last: Option<Result<()>>,
}

type SlotRef = Arc<(Mutex<Slot>, Condvar)>;

fn slot(target: &Path) -> SlotRef {
    static SLOTS: OnceLock<Mutex<HashMap<PathBuf, SlotRef>>> = OnceLock::new();
    let mut m = SLOTS.get_or_init(Default::default).lock().unwrap_or_else(|p| p.into_inner());
    Arc::clone(m.entry(target.to_path_buf()).or_default())
}

/// Saves `text` to `target`. If a save of `target` is running, waits; the newest waiting text is
/// written in one further save when it ends, and every waiter it covers gets that save's result.
pub(crate) fn write_single_flight(target: &Path, shown: &str, text: &str) -> Result<()> {
    let s = slot(target);
    let (m, cv) = &*s;
    let mut g = m.lock().unwrap_or_else(|p| p.into_inner());
    g.next_gen += 1;
    let mine = g.next_gen;
    g.pending = Some((mine, text.to_string()));
    if g.running {
        probe(shown, |p| p.waiting += 1);
        while g.done_gen < mine {
            g = cv.wait(g).unwrap_or_else(|p| p.into_inner());
        }
        probe(shown, |p| p.waiting -= 1);
        return g.last.clone().unwrap_or(Ok(()));
    }
    g.running = true;
    let mut own: Option<Result<()>> = None;
    while let Some((gen, t)) = g.pending.take() {
        drop(g);
        let r = save_once(target, shown, t.as_bytes());
        g = m.lock().unwrap_or_else(|p| p.into_inner());
        g.done_gen = gen;
        g.last = Some(r.clone());
        own.get_or_insert(r);
        cv.notify_all();
    }
    g.running = false;
    own.unwrap_or(Ok(()))
}

/// A plain atomic write (app data, snapshots, recent list): same temp-flush-replace steps.
pub(crate) fn write_file(target: &Path, text: &str) -> Result<()> {
    save_once(target, &display(target), text.as_bytes())
}
