//! US-079-AC3 and US-079-AC4: the app configuration the build uses gives the webview no file system
//! and no remote code. Reads `src-tauri/capabilities/*.json` and `src-tauri/tauri.conf.json`.
mod common;
use common::*;
use serde_json::Value;

// @covers US-079-AC3
#[test]
fn us_079_ac3_capabilities_grant_the_webview_no_file_system_permission() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../capabilities");
    let mut perms = Vec::new();
    for e in std::fs::read_dir(&dir).unwrap() {
        let p = e.unwrap().path();
        let v: Value = serde_json::from_str(&std::fs::read_to_string(&p).unwrap()).unwrap();
        for perm in v["permissions"].as_array().expect("permissions array") {
            let id = perm.as_str().or_else(|| perm["identifier"].as_str()).unwrap().to_string();
            perms.push(id);
        }
    }
    assert!(!perms.is_empty());
    for id in &perms {
        let plugin = id.split(':').next().unwrap();
        assert!(!["fs", "shell", "opener", "http", "dialog", "persisted-scope"].contains(&plugin), "webview permission {id}");
        assert!(!id.contains("scope"), "no file scope is granted: {id}");
    }
    // No file-system plugin is compiled into the app either.
    let cargo = repo_file("src-tauri/Cargo.toml");
    for plugin in ["tauri-plugin-fs", "tauri-plugin-shell", "tauri-plugin-opener", "tauri-plugin-http"] {
        assert!(!cargo.contains(plugin), "{plugin} in src-tauri/Cargo.toml");
    }
}

fn directives(csp: &str) -> std::collections::HashMap<String, Vec<String>> {
    csp.split(';')
        .filter_map(|d| {
            let mut it = d.split_whitespace();
            let name = it.next()?.to_string();
            Some((name, it.map(str::to_string).collect()))
        })
        .collect()
}

fn host(url: &str) -> String {
    url.split("://").nth(1).unwrap().split('/').next().unwrap().to_string()
}

// @covers US-079-AC4
#[test]
fn us_079_ac4_csp_allows_no_remote_scripts_or_frames_and_network_only_to_update_hosts() {
    let conf: Value = serde_json::from_str(&repo_file("src-tauri/tauri.conf.json")).unwrap();
    let csp = conf["app"]["security"]["csp"].as_str().expect("a CSP string is configured");
    let d = directives(csp);
    let update_hosts: Vec<String> = conf["plugins"]["updater"]["endpoints"]
        .as_array()
        .unwrap()
        .iter()
        .map(|u| host(u.as_str().unwrap()))
        .collect();
    assert!(!update_hosts.is_empty());

    assert_eq!(d["default-src"], vec!["'self'"]);
    assert_eq!(d["script-src"], vec!["'self'"], "scripts only from the app itself");
    assert_eq!(d["frame-src"], vec!["'none'"]);
    assert_eq!(d["child-src"], vec!["'none'"]);
    assert_eq!(d["object-src"], vec!["'none'"]);
    let local = ["'self'", "ipc:", "http://ipc.localhost"];
    for src in &d["connect-src"] {
        let ok = local.contains(&src.as_str()) || update_hosts.iter().any(|h| src == &format!("https://{h}"));
        assert!(ok, "connect-src allows {src}");
    }
    // No directive anywhere allows a remote origin except connect-src to the update hosts.
    for (name, srcs) in &d {
        for src in srcs {
            let remote = src.starts_with("https:") || src.starts_with("http:") && src != "http://ipc.localhost" || src == "*" || src.starts_with("ws");
            assert!(!remote || name == "connect-src", "{name} allows {src}");
        }
    }
    assert!(conf["app"]["security"]["dangerousDisableAssetCspModification"].is_null());
}
