//! The endpoint (CONTRACTS.md 11.3): where it is, who may open it, and that it exists only while listening.

mod common;

use common::*;
use mcpbridge::{ChannelClient, Connector, Endpoint, ErrorCode, Listener};
use serde_json::json;

// @covers US-101-AC2
#[test]
fn us_101_ac2_the_windows_endpoint_is_the_pipe_named_from_the_lower_cased_local_app_data_hash() {
    let folders = fileio::Folders { settings: r"C:\Users\A\AppData\Roaming\x".into(), snapshots: String::new(), log: String::new() };
    let local = r"C:\Users\A B\AppData\Local";
    let ep = mcpbridge::endpoint(&folders, fileio::Platform::Windows, |k| if k == "LOCALAPPDATA" { Some(local.to_string()) } else { None }).unwrap();
    let hex = fileio::sha256_hex(local.to_lowercase().as_bytes());
    assert_eq!(ep, Endpoint::Pipe(format!(r"\\.\pipe\page-one-mcp-{}", &hex[..16])));
    // The same folder spelled in another case names the same pipe.
    let upper = mcpbridge::endpoint(&folders, fileio::Platform::Windows, |_| Some(local.to_uppercase())).unwrap();
    assert_eq!(upper, ep);
    assert!(mcpbridge::endpoint(&folders, fileio::Platform::Windows, |_| None).is_err(), "no %LOCALAPPDATA%, no endpoint");
}

// @covers US-101-AC1
#[test]
fn us_101_ac1_the_macos_and_linux_endpoint_is_mcp_sock_in_the_settings_folder() {
    for platform in [fileio::Platform::MacOs, fileio::Platform::Linux] {
        let folders = fileio::Folders { settings: "/Users/a/Library/Application Support/com.mdalfianahmad.pageone".into(), snapshots: String::new(), log: String::new() };
        let ep = mcpbridge::endpoint(&folders, platform, |_| None).unwrap();
        assert_eq!(ep, Endpoint::Unix("/Users/a/Library/Application Support/com.mdalfianahmad.pageone/mcp/sock".into()));
    }
    // A socket path over 103 bytes fails with path_too_long.
    let long = fileio::Folders { settings: format!("/{}", "d".repeat(95)), snapshots: String::new(), log: String::new() };
    assert_eq!(format!("{}/mcp/sock", long.settings).len(), 105);
    let e = mcpbridge::endpoint(&long, fileio::Platform::MacOs, |_| None).unwrap_err();
    assert_eq!(e.code, ErrorCode::PathTooLong);
    let fits = fileio::Folders { settings: format!("/{}", "d".repeat(93)), snapshots: String::new(), log: String::new() };
    assert_eq!(format!("{}/mcp/sock", fits.settings).len(), 103);
    assert!(mcpbridge::endpoint(&fits, fileio::Platform::Linux, |_| None).is_ok());
}

// @covers US-101-AC1
#[cfg(unix)]
#[test]
fn us_101_ac1_the_mcp_folder_is_0700_before_bind_and_the_socket_and_token_are_0600() {
    use std::os::unix::fs::{FileTypeExt, PermissionsExt};
    let dir = temp_dir("modes");
    // A pre-existing folder with loose permissions is tightened before the bind, too.
    for preexisting in [false, true] {
        if preexisting {
            std::fs::create_dir_all(dir.join("mcp")).unwrap();
            std::fs::set_permissions(dir.join("mcp"), std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        let ep = test_endpoint(&dir);
        let (relay, _) = FakeRelay::echo();
        let (_, sink) = status_log();
        let l = Listener::start(&ep, &dir, relay, sink).unwrap();
        let mode = |p: &std::path::Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&dir.join("mcp")), 0o700, "mcp folder");
        let sock = dir.join("mcp/sock");
        assert!(std::fs::metadata(&sock).unwrap().file_type().is_socket());
        assert_eq!(mode(&sock), 0o600, "socket");
        assert_eq!(mode(&dir.join("mcp-token")), 0o600, "token");
        l.stop();
        if !preexisting {
            std::fs::remove_dir_all(dir.join("mcp")).unwrap();
        }
    }
}

/// True when nothing can be connected to at the endpoint.
fn endpoint_absent(ep: &Endpoint) -> bool {
    let file_absent = match ep {
        Endpoint::Unix(p) => !p.exists(),
        Endpoint::Pipe(_) => true,
    };
    file_absent && mcpbridge::connect(ep).is_err()
}

fn no_endpoint_before_on_and_after_off(ep: Endpoint, dir: &std::path::Path) {
    assert!(endpoint_absent(&ep), "before listening: no endpoint");
    let mut client = ChannelClient::new(ep.clone(), dir);
    assert_eq!(client.call("read_script", &json!({})).unwrap_err().code, ErrorCode::AppUnavailable, "a client's connect fails");

    let (relay, _) = FakeRelay::echo();
    let (_, sink) = status_log();
    let l = Listener::start(&ep, dir, relay, sink).unwrap();
    assert!(mcpbridge::connect(&ep).is_ok(), "while listening the endpoint opens");
    l.stop();

    assert!(endpoint_absent(&ep), "after turning off: no endpoint");
    assert!(!dir.join("mcp-token").exists(), "and no token");
    let mut client = ChannelClient::new(ep.clone(), dir);
    assert_eq!(client.call("read_script", &json!({})).unwrap_err().code, ErrorCode::AppUnavailable);
}

// @covers US-100-AC3
#[cfg(unix)]
#[test]
fn us_100_ac3_unix_no_socket_file_before_listening_or_after_turning_off() {
    let dir = temp_dir("ac3u");
    let ep = test_endpoint(&dir);
    let Endpoint::Unix(path) = &ep else { panic!("a Unix socket on this system") };
    assert!(!path.exists());
    no_endpoint_before_on_and_after_off(ep.clone(), &dir);
    assert!(!path.exists(), "the socket file is removed");
}

// @covers US-100-AC3
#[cfg(windows)]
#[test]
fn us_100_ac3_windows_opening_the_pipe_fails_before_listening_and_after_turning_off() {
    let dir = temp_dir("ac3w");
    let ep = test_endpoint(&dir);
    assert!(matches!(ep, Endpoint::Pipe(_)));
    no_endpoint_before_on_and_after_off(ep, &dir);
}
