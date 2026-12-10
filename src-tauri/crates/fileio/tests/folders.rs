//! US-004-AC3 and US-005-AC1: where the settings, snapshots, and log folders live.
mod common;
use common::*;
use fileio::{Folders, Platform};

/// The placeholders the document uses for the user's home and environment.
fn doc_env(k: &str) -> Option<String> {
    match k {
        "HOME" => Some("~".into()),
        "APPDATA" => Some("%APPDATA%".into()),
        "LOCALAPPDATA" => Some("%LOCALAPPDATA%".into()),
        _ => None,
    }
}

fn components(p: &str, platform: Platform) -> Vec<String> {
    p.split(['/', '\\'])
        .filter(|c| !c.is_empty())
        .map(|c| if platform == Platform::Windows { c.to_lowercase() } else { c.to_string() })
        .collect()
}

fn inside(child: &str, parent: &str, platform: Platform) -> bool {
    let (c, p) = (components(child, platform), components(parent, platform));
    c.len() >= p.len() && c[..p.len()] == p[..]
}

#[test]
fn identifier_matches_the_bundle_identifier() {
    let conf: serde_json::Value = serde_json::from_str(&repo_file("src-tauri/tauri.conf.json")).unwrap();
    assert_eq!(conf["identifier"].as_str(), Some(fileio::IDENTIFIER));
}

// @covers US-004-AC3
#[test]
fn us_004_ac3_snapshots_path_is_in_the_per_user_data_folder_not_the_install_path() {
    let env = |k: &str| match k {
        "HOME" => Some("/Users/writer".to_string()),
        "APPDATA" => Some(r"C:\Users\writer\AppData\Roaming".to_string()),
        "LOCALAPPDATA" => Some(r"C:\Users\writer\AppData\Local".to_string()),
        _ => None,
    };
    for platform in [Platform::MacOs, Platform::Windows] {
        let f = fileio::resolve_folders(platform, env).unwrap();
        let installs = fileio::install_paths(platform, env).unwrap();
        assert!(!installs.is_empty());
        for install in &installs {
            for p in [&f.snapshots, &f.settings, &f.log] {
                assert!(!inside(p, install, platform), "{platform:?}: {p} is inside the install path {install}");
            }
        }
        let home = if platform == Platform::MacOs { "/Users/writer" } else { r"C:\Users\writer\AppData" };
        assert!(inside(&f.snapshots, home, platform), "{platform:?}: {} is in the per-user area", f.snapshots);
        assert!(components(&f.snapshots, platform).contains(&fileio::IDENTIFIER.to_string()));
    }
    // The macOS install path is the app bundle itself.
    assert_eq!(fileio::install_paths(Platform::MacOs, env).unwrap(), vec!["/Applications/Page One.app".to_string()]);
}

fn doc_folders(md: &str, heading: &str) -> Folders {
    let section = md.split("## Folders").nth(1).expect("## Folders section").split("\n## ").next().unwrap();
    let block = section.split(&format!("**{heading}**")).nth(1).unwrap_or_else(|| panic!("{heading} block"));
    let value = |label: &str| -> String {
        let line = block.lines().find(|l| l.starts_with(&format!("- {label}: "))).unwrap_or_else(|| panic!("{heading} {label}"));
        line.split('`').nth(1).unwrap().to_string()
    };
    Folders { settings: value("Settings"), snapshots: value("Snapshots"), log: value("Log") }
}

// @covers US-005-AC1
#[test]
fn us_005_ac1_install_doc_names_the_folders_the_app_resolves() {
    let md = repo_file("docs/INSTALL.md");
    for (platform, heading) in [(Platform::MacOs, "macOS"), (Platform::Windows, "Windows")] {
        let resolved = fileio::resolve_folders(platform, doc_env).unwrap();
        assert_eq!(doc_folders(&md, heading), resolved, "{heading}");
    }
}
