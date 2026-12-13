//! US-101-AC3: the feature opens no network socket, and the crate depends only on what CONTRACTS.md 11.9 lists.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

fn crate_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn repo_root() -> PathBuf {
    crate_dir().join("../../..").canonicalize().unwrap()
}

fn rust_files(dir: &Path, out: &mut Vec<PathBuf>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let p = entry.unwrap().path();
        if p.is_dir() {
            rust_files(&p, out);
        } else if p.extension().and_then(|e| e.to_str()) == Some("rs") {
            out.push(p);
        }
    }
}

/// `section header` → the non-empty, non-comment lines under it, whitespace removed.
fn sections(toml: &str) -> Vec<(String, BTreeSet<String>)> {
    let mut out: Vec<(String, BTreeSet<String>)> = Vec::new();
    for line in toml.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.starts_with('[') {
            out.push((line.to_string(), BTreeSet::new()));
        } else if let Some(last) = out.last_mut() {
            last.1.insert(line.split_whitespace().collect::<String>());
        }
    }
    out
}

fn dependency_sections(toml: &str) -> Vec<(String, BTreeSet<String>)> {
    sections(toml).into_iter().filter(|(h, _)| h.contains("dependencies")).collect()
}

// @covers US-101-AC3
#[test]
fn us_101_ac3_no_network_socket_types_in_the_app_shell_or_the_bridge() {
    let root = repo_root();
    let mut files = Vec::new();
    rust_files(&root.join("src-tauri/src"), &mut files);
    rust_files(&root.join("src-tauri/crates/mcpbridge/src"), &mut files);
    assert!(files.iter().any(|f| f.ends_with("assistant.rs")), "src-tauri/src/assistant.rs is scanned");
    assert!(files.iter().any(|f| f.ends_with("server.rs")), "mcpbridge/src/server.rs is scanned");
    for f in &files {
        let text = std::fs::read_to_string(f).unwrap();
        for banned in ["TcpListener", "TcpStream", "UdpSocket", "ToSocketAddrs"] {
            assert!(!text.contains(banned), "{} contains {banned}", f.display());
        }
    }
}

// @covers US-101-AC3
#[test]
fn us_101_ac3_dependencies_are_exactly_those_in_contracts_11_9() {
    let contracts = std::fs::read_to_string(repo_root().join("CONTRACTS.md")).unwrap();
    let start = contracts.find("### 11.9").expect("CONTRACTS.md has section 11.9");
    let rest = &contracts[start..];
    let open = rest.find("```toml").expect("11.9 has a toml block") + "```toml".len();
    let close = open + rest[open..].find("```").unwrap();
    let expected = dependency_sections(&rest[open..close]);
    assert_eq!(expected.len(), 2, "11.9 lists [dependencies] and the Windows target dependencies");

    let manifest = std::fs::read_to_string(crate_dir().join("Cargo.toml")).unwrap();
    let actual = dependency_sections(&manifest);
    assert_eq!(actual, expected, "mcpbridge's dependency sections (including dev and build) equal CONTRACTS.md 11.9");
    assert!(!manifest.contains("tauri"), "no Tauri dependency");
}
