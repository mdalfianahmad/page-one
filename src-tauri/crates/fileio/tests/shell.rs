//! The bodies of `shell_open_folder` and `shell_open_release_page` (US-076-AC4, US-009-AC2), and the
//! opener command line they build. Moved here from `src-tauri/src/commands.rs` so CI's native job runs
//! them. The spawning tests are unix-only: `open` / `xdg-open` are replaced by a script first on `PATH`
//! that records its arguments. The command-line builder tests run on every platform.
mod common;
use fileio::{ErrorKind, OpenTarget, Platform};

// ---- the opener command line (pure; every platform) --------------------------------

// @covers US-076-AC4
#[test]
fn us_076_ac4_windows_folder_with_a_comma_and_spaces_is_one_quoted_explorer_argument() {
    let o = fileio::opener_command(Platform::Windows, OpenTarget::Folder(r"C:\Users\Ana Lee\Drafts, final")).unwrap();
    assert_eq!(o.program, "explorer.exe");
    // Passed verbatim (raw): explorer splits an unquoted argument at commas.
    assert!(o.raw);
    assert_eq!(o.arg, r#""C:\Users\Ana Lee\Drafts, final""#);

    let o = fileio::opener_command(Platform::Windows, OpenTarget::Folder(r"C:\a,b")).unwrap();
    assert_eq!((o.program, o.arg.as_str(), o.raw), ("explorer.exe", r#""C:\a,b""#, true));
    let o = fileio::opener_command(Platform::Windows, OpenTarget::Folder(r"\\server\share\x, y")).unwrap();
    assert_eq!(o.arg, r#""\\server\share\x, y""#);
}

// @covers US-076-AC4
#[test]
fn us_076_ac4_windows_folder_that_could_break_out_of_its_quotes_is_refused() {
    for bad in [r#"C:\a"b"#, "C:\\a\nb", "relative\\dir", ""] {
        let err = fileio::opener_command(Platform::Windows, OpenTarget::Folder(bad)).unwrap_err();
        assert_eq!(err.kind, ErrorKind::InvalidName, "{bad:?}");
    }
}

// @covers US-076-AC4
#[test]
fn us_076_ac4_macos_and_linux_pass_the_folder_as_one_plain_argument() {
    let o = fileio::opener_command(Platform::MacOs, OpenTarget::Folder("/Users/ana/Drafts, final")).unwrap();
    assert_eq!((o.program, o.arg.as_str(), o.raw), ("open", "/Users/ana/Drafts, final", false));
    let o = fileio::opener_command(Platform::Linux, OpenTarget::Folder("/home/ana/a, b")).unwrap();
    assert_eq!((o.program, o.arg.as_str(), o.raw), ("xdg-open", "/home/ana/a, b", false));
}

// @covers US-009-AC2
#[test]
fn us_009_ac2_the_release_url_goes_to_the_opener_unchanged() {
    let url = fileio::release_page_url("1.0.1").unwrap();
    assert_eq!(url, "https://github.com/mdalfianahmad/page-one/releases/tag/v1.0.1");
    let o = fileio::opener_command(Platform::Windows, OpenTarget::Url(&url)).unwrap();
    assert_eq!((o.program, o.arg.as_str()), ("explorer.exe", url.as_str()));
    let o = fileio::opener_command(Platform::MacOs, OpenTarget::Url(&url)).unwrap();
    assert_eq!((o.program, o.arg.as_str(), o.raw), ("open", url.as_str(), false));
    assert_eq!(fileio::release_page_url("2.0.0-rc.1").unwrap(), "https://github.com/mdalfianahmad/page-one/releases/tag/v2.0.0-rc.1");
}

// @covers US-009-AC2
#[test]
fn us_009_ac2_a_version_that_is_not_a_version_gives_no_url() {
    for v in ["", "1.0.1&calc", "1.0.1/../../evil", "1.0.1 --x", "v1.0.1", "1..0", "1.0", "1.0.1,2"] {
        assert_eq!(fileio::release_page_url(v).unwrap_err().kind, ErrorKind::InvalidName, "{v}");
    }
}

// ---- spawning, with a fake opener (unix) -------------------------------------------

#[cfg(unix)]
mod spawning {
    use super::common::*;
    use super::*;
    use std::path::Path;
    use std::path::PathBuf;
    use std::sync::{Mutex, MutexGuard, OnceLock};
    use std::time::{Duration, Instant};

    struct Env {
        record: PathBuf,
    }

    /// The opener scripts write each argument on its own line, then a `--` line, to `record`.
    fn env() -> (MutexGuard<'static, ()>, &'static Env) {
        static LOCK: Mutex<()> = Mutex::new(());
        static ENV: OnceLock<Env> = OnceLock::new();
        let guard = LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let env = ENV.get_or_init(|| {
            let bin = root().join("bin");
            std::fs::create_dir_all(&bin).unwrap();
            let record = root().join("opened.txt");
            let script = format!("#!/bin/sh\nfor a in \"$@\"; do printf '%s\\n' \"$a\" >> '{r}'; done\nprintf -- '--\\n' >> '{r}'\n", r = record.display());
            for name in ["open", "xdg-open"] {
                let p = bin.join(name);
                std::fs::write(&p, &script).unwrap();
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755)).unwrap();
            }
            std::env::set_var("PATH", format!("{}:{}", bin.display(), std::env::var("PATH").unwrap_or_default()));
            Env { record }
        });
        let _ = std::fs::remove_file(&env.record);
        (guard, env)
    }

    /// Each opener call's argument list, once `n` calls have been recorded (or after 10 s).
    fn opened(env: &Env, n: usize) -> Vec<Vec<String>> {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let text = std::fs::read_to_string(&env.record).unwrap_or_default();
            let calls: Vec<Vec<String>> = text
                .split_terminator("--\n")
                .map(|c| c.lines().map(String::from).collect())
                .collect();
            if calls.len() >= n || Instant::now() > deadline {
                return calls;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    /// Nothing was opened: waits long enough for a spawned opener to have recorded.
    fn nothing_opened(env: &Env) -> bool {
        std::thread::sleep(Duration::from_millis(300));
        !env.record.exists()
    }

    fn script_in(folder: &str, name: &str, granted: bool) -> String {
        let d = dir("shell").join(folder);
        std::fs::create_dir_all(&d).unwrap();
        let p = d.join(format!("{name}.fountain"));
        std::fs::write(&p, "INT. ROOM - DAY\n").unwrap();
        if granted {
            fileio::grant_script(&s(&p)).unwrap()
        } else {
            s(&p)
        }
    }

    fn snapshots_root() -> PathBuf {
        root().join("app").join("snapshots")
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_open_snapshots_folder_opens_the_current_scripts_snapshot_folder() {
        let (_g, env) = env();
        let path = script_in("alpha", "alpha", true);
        let entry = fileio::snapshot_write(&path, 1, "INT. ROOM - DAY\n").unwrap();

        fileio::open_folder(Some("snapshots"), Some(&path)).unwrap();

        let calls = opened(env, 1);
        assert_eq!(calls.len(), 1, "opened: {calls:?}");
        assert_eq!(calls[0].len(), 1, "one argument: {calls:?}");
        let dir = Path::new(&calls[0][0]);
        assert!(dir.join(&entry.name).is_file(), "{dir:?} does not hold {}", entry.name);
        assert!(dir.starts_with(snapshots_root()));
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_script_with_no_snapshots_yet_gets_its_folder_created_and_opened() {
        let (_g, env) = env();
        let path = script_in("beta", "beta", true);

        fileio::open_folder(Some("snapshots"), Some(&path)).unwrap();

        let calls = opened(env, 1);
        assert_eq!(calls.len(), 1, "opened: {calls:?}");
        assert!(Path::new(&calls[0][0]).is_dir());
        // The folder opened is the one the first snapshot then goes into.
        let entry = fileio::snapshot_write(&path, 1, "x\n").unwrap();
        assert!(Path::new(&calls[0][0]).join(&entry.name).is_file());
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_script_not_given_to_the_app_is_refused_and_nothing_is_opened_or_created() {
        let (_g, env) = env();
        let path = script_in("gamma", "gamma", false);
        let before = std::fs::read_dir(snapshots_root()).map(|d| d.count()).unwrap_or(0);

        let err = fileio::open_folder(Some("snapshots"), Some(&path)).unwrap_err();
        assert_eq!(err.kind, ErrorKind::NotGranted);
        let err = fileio::open_folder(Some("script"), Some(&path)).unwrap_err();
        assert_eq!(err.kind, ErrorKind::NotGranted);

        assert!(nothing_opened(env));
        assert_eq!(std::fs::read_dir(snapshots_root()).map(|d| d.count()).unwrap_or(0), before);
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_malformed_target_is_refused_and_nothing_is_opened() {
        let (_g, env) = env();
        let path = script_in("delta", "delta", true);
        let dotdot = format!("{path}/../../delta/delta.fountain");
        for (area, script) in [
            (Some("elsewhere"), None),
            (Some("snapshots"), None),
            (Some("script"), None),
            (None, Some(path.as_str())),
            (None, None),
            (Some("snapshots"), Some(dotdot.as_str())),
        ] {
            let err = fileio::open_folder(area, script).unwrap_err();
            assert!(matches!(err.kind, ErrorKind::InvalidName | ErrorKind::NotGranted), "{area:?} {script:?}: {err:?}");
        }
        assert!(nothing_opened(env));
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_the_other_folder_targets_resolve_natively() {
        let (_g, env) = env();
        let path = script_in("epsilon", "epsilon", true);
        fileio::open_folder(Some("script"), Some(&path)).unwrap();
        let calls = opened(env, 1);
        fileio::open_folder(Some("log"), None).unwrap();
        let calls2 = opened(env, 2);
        fileio::open_folder(Some("settings"), None).unwrap();
        let calls3 = opened(env, 3);
        let parent = s(Path::new(&path).parent().unwrap());
        assert_eq!(calls, vec![vec![parent]]);
        assert_eq!(calls2[1], vec![s(&root().join("app").join("log"))]);
        assert_eq!(calls3[2], vec![s(&root().join("app").join("settings"))]);
    }

    // @covers US-076-AC4
    #[test]
    fn us_076_ac4_a_script_folder_with_a_comma_and_spaces_is_opened_as_one_argument() {
        let (_g, env) = env();
        let path = script_in("Drafts, final cut", "zeta", true);
        fileio::open_folder(Some("script"), Some(&path)).unwrap();
        let calls = opened(env, 1);
        assert_eq!(calls, vec![vec![s(Path::new(&path).parent().unwrap())]]);
        assert!(calls[0][0].ends_with("Drafts, final cut"));
    }

    // @covers US-009-AC2
    #[test]
    fn us_009_ac2_the_release_page_opened_is_the_one_for_that_version_only() {
        let (_g, env) = env();
        fileio::open_release_page("1.0.1").unwrap();
        assert_eq!(opened(env, 1), vec![vec!["https://github.com/mdalfianahmad/page-one/releases/tag/v1.0.1".to_string()]]);
    }

    // @covers US-009-AC2
    #[test]
    fn us_009_ac2_a_version_that_is_not_a_version_is_refused_and_nothing_is_opened() {
        let (_g, env) = env();
        for v in ["", "1.0.1&calc", "1.0.1/../../evil", "1.0.1 --x", "v1.0.1", "1..0"] {
            assert_eq!(fileio::open_release_page(v).unwrap_err().kind, ErrorKind::InvalidName, "{v}");
        }
        assert!(nothing_opened(env));
    }
}
