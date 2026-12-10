//! Launch arguments (`--self-test <path>`, `--self-test-fail`, a script path) and the self-test
//! result file (US-095). Pure Rust, no Tauri, so it is tested with `cargo test -p launch`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfTestArgs { pub result_path: String, pub force_fail: bool }

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchArgs { pub script_path: Option<String>, pub self_test: Option<SelfTestArgs> }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SelfTestResult { pub name: String, pub pass: bool, pub detail: String }

/// How long the native side waits for the webview to report before failing the self-test.
pub const SELF_TEST_TIMEOUT_SECS: u64 = 180;

/// Reads the process arguments (the first is the program). `--self-test <path>` starts a self-test;
/// `--self-test-fail` makes one built-in check fail on purpose. Any other plain argument is the
/// script to open. `--self-test` without a path is refused, so CI never mistakes a typo for a pass.
pub fn parse_args(args: &[String]) -> Result<LaunchArgs, String> {
    let mut script_path = None;
    let mut result_path = None;
    let mut wants_self_test = false;
    let mut force_fail = false;
    let mut rest = args.iter().skip(1);
    while let Some(arg) = rest.next() {
        match arg.as_str() {
            "--self-test" => {
                wants_self_test = true;
                match rest.next() {
                    Some(p) if !p.starts_with("--") => result_path = Some(p.clone()),
                    _ => return Err("--self-test needs a result path".into()),
                }
            }
            "--self-test-fail" => force_fail = true,
            a if a.starts_with('-') => {} // -psn_* from macOS Finder, unknown flags
            a => {
                if script_path.is_none() {
                    script_path = Some(a.to_string());
                }
            }
        }
    }
    let self_test = match (wants_self_test, result_path) {
        (true, Some(result_path)) => Some(SelfTestArgs { result_path, force_fail }),
        _ => None,
    };
    Ok(LaunchArgs { script_path, self_test })
}

#[derive(Serialize)]
struct ResultFile<'a> {
    results: &'a [SelfTestResult],
}

/// Writes `{"results": [...]}` to `path` and returns the exit code: 0 only if there is at least one
/// result and every result passed.
pub fn finish(path: &str, results: &[SelfTestResult]) -> std::io::Result<i32> {
    let json = serde_json::to_string_pretty(&ResultFile { results }).map_err(std::io::Error::other)?;
    std::fs::write(path, json)?;
    let ok = !results.is_empty() && results.iter().all(|r| r.pass);
    Ok(if ok { 0 } else { 1 })
}

/// The webview did not report in time: write a failing result and return a non-zero code.
pub fn finish_timed_out(path: &str, secs: u64) -> std::io::Result<i32> {
    let detail = format!("The webview did not report self-test results within {secs} s");
    finish(path, &[SelfTestResult { name: "selftest-timeout".into(), pass: false, detail }])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    // @covers US-095-AC1
    #[test]
    fn us_095_ac1_self_test_path_is_parsed() {
        let parsed = parse_args(&args(&["page-one", "--self-test", "/tmp/r.json"])).unwrap();
        assert_eq!(
            parsed.self_test,
            Some(SelfTestArgs { result_path: "/tmp/r.json".into(), force_fail: false })
        );
        assert_eq!(parsed.script_path, None);
    }

    // @covers US-095-AC1
    #[test]
    fn us_095_ac1_finish_writes_json_and_exits_0_only_if_every_check_passed() {
        let dir = std::env::temp_dir().join(format!("launch-ac1-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("result.json");
        let pass = vec![
            SelfTestResult { name: "a".into(), pass: true, detail: "ok".into() },
            SelfTestResult { name: "b".into(), pass: true, detail: "".into() },
        ];
        assert_eq!(finish(path.to_str().unwrap(), &pass).unwrap(), 0);
        let written: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(
            written,
            serde_json::json!({"results": [
                {"name": "a", "pass": true, "detail": "ok"},
                {"name": "b", "pass": true, "detail": ""}
            ]})
        );

        let one_fails = vec![
            SelfTestResult { name: "a".into(), pass: true, detail: "".into() },
            SelfTestResult { name: "b".into(), pass: false, detail: "broken".into() },
        ];
        assert_ne!(finish(path.to_str().unwrap(), &one_fails).unwrap(), 0);
        let written: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(written["results"][1], serde_json::json!({"name": "b", "pass": false, "detail": "broken"}));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    // @covers US-095-AC1
    #[test]
    fn us_095_ac1_no_checks_or_no_answer_is_a_failure() {
        let dir = std::env::temp_dir().join(format!("launch-ac1b-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("result.json");
        // An empty run proves nothing: it fails.
        assert_ne!(finish(path.to_str().unwrap(), &[]).unwrap(), 0);
        // The webview never answered: the native timeout writes a failing result.
        assert_ne!(finish_timed_out(path.to_str().unwrap(), 120).unwrap(), 0);
        let written: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(written["results"][0]["pass"], serde_json::json!(false));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    // @covers US-095-AC2
    #[test]
    fn us_095_ac2_self_test_fail_flag_is_parsed_and_a_failing_run_exits_non_zero() {
        let parsed = parse_args(&args(&["page-one", "--self-test", "r.json", "--self-test-fail"])).unwrap();
        assert_eq!(parsed.self_test, Some(SelfTestArgs { result_path: "r.json".into(), force_fail: true }));
        let parsed = parse_args(&args(&["page-one", "--self-test-fail", "--self-test", "r.json"])).unwrap();
        assert_eq!(parsed.self_test.unwrap().force_fail, true);

        let dir = std::env::temp_dir().join(format!("launch-ac2-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("result.json");
        let forced = vec![SelfTestResult { name: "force-fail".into(), pass: false, detail: "Failing on purpose".into() }];
        assert_ne!(finish(path.to_str().unwrap(), &forced).unwrap(), 0);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn self_test_without_a_path_is_refused() {
        assert!(parse_args(&args(&["page-one", "--self-test"])).is_err());
        assert!(parse_args(&args(&["page-one", "--self-test", "--self-test-fail"])).is_err());
        // --self-test-fail alone does not start a self-test.
        assert_eq!(parse_args(&args(&["page-one", "--self-test-fail"])).unwrap().self_test, None);
    }

    #[test]
    fn a_plain_argument_is_the_script_path() {
        let parsed = parse_args(&args(&["page-one", "/Users/a/Late Shift.fountain"])).unwrap();
        assert_eq!(parsed.script_path.as_deref(), Some("/Users/a/Late Shift.fountain"));
        assert_eq!(parsed.self_test, None);
        // macOS adds -psn_* when launched from Finder; it is not a script.
        let parsed = parse_args(&args(&["page-one", "-psn_0_12345"])).unwrap();
        assert_eq!(parsed.script_path, None);
    }
}
