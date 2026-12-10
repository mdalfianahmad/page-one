//! US-071-AC2: a real child process is killed at random points while it saves `feature-120.fountain`;
//! after every kill the script is a complete earlier or later version. Fixed seed, 200 runs.
mod common;
use common::*;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::time::Duration;

const SEED: u64 = 0x0071_0002_5EED;
const RUNS: usize = 200;
const CHILD_ENV: &str = "PAGE_ONE_FILEIO_CHILD_SCRIPT";

/// xorshift64*: deterministic, no dependency.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
}

/// Versions the child cycles through: the fixture, then the fixture with a growing tail. Every one is
/// a complete script; a torn write would match none of them.
fn versions() -> Vec<String> {
    let base = fixture("feature-120.fountain");
    (0..4)
        .map(|i| if i == 0 { base.clone() } else { format!("{base}\nINT. VERSION {i} - DAY\n\nSaved version {i}.\n") })
        .collect()
}

/// The child: runs only when spawned by the parent test (the env var names the script to save).
#[test]
fn child_saver_process() {
    let Ok(path) = std::env::var(CHILD_ENV) else { return };
    root();
    let path = fileio::grant_script(&path).unwrap();
    let vs = versions();
    // Continue the cycle from the version on disk, so progress made before a kill is kept.
    let now = std::fs::read_to_string(&path).unwrap();
    let mut i = vs.iter().position(|v| *v == now).map_or(1, |k| k + 1);
    println!("PAGE-ONE-CHILD-READY");
    loop {
        fileio::write_atomic(&path, &vs[i % vs.len()]).unwrap();
        i += 1;
    }
}

// @covers US-071-AC2
#[test]
fn us_071_ac2_forced_termination_200_times_leaves_a_complete_earlier_or_later_version() {
    let vs = versions();
    assert!(vs[0].len() > 100_000, "feature-120 is the full 120-page fixture");
    let d = dir("ac2");
    let script = d.join("feature-120.fountain");
    std::fs::write(&script, &vs[0]).unwrap();
    let exe = std::env::current_exe().unwrap();
    let mut rng = Rng(SEED);
    let mut seen = std::collections::BTreeSet::new();

    for run in 0..RUNS {
        let mut child = Command::new(&exe)
            .args(["child_saver_process", "--exact", "--nocapture", "--test-threads=1"])
            .env(CHILD_ENV, &script)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn the child process");
        let mut out = BufReader::new(child.stdout.take().unwrap());
        let mut line = String::new();
        loop {
            line.clear();
            assert!(out.read_line(&mut line).unwrap() > 0, "run {run}: child exited before it was ready");
            if line.trim_end().ends_with("PAGE-ONE-CHILD-READY") {
                break;
            }
        }
        // A random point: 0 to 60 ms into the save loop, in 0.1 ms steps.
        std::thread::sleep(Duration::from_micros(rng.next() % 600 * 100));
        let pid = child.id();
        child.kill().expect("force-terminate the child");
        child.wait().unwrap();
        // The child's own app-data folder (see common::root) is left behind by the kill.
        let _ = std::fs::remove_dir_all(std::env::temp_dir().join(format!("page-one-fileio-{pid}")));

        let got = std::fs::read_to_string(&script).unwrap_or_else(|e| panic!("run {run}: unreadable: {e}"));
        let idx = vs.iter().position(|v| *v == got);
        assert!(idx.is_some(), "run {run}: the script is not a complete version ({} bytes)", got.len());
        seen.insert(idx.unwrap());
    }
    // The kills landed at different points of the cycle, so more than one version was observed.
    assert!(seen.len() > 1, "versions seen: {seen:?}");
}
