//! `app_relaunch` (US-006-AC5) restarts the process with `tauri::process::restart`, which exits without
//! `RunEvent::Exit`, so the assistant cleanup of US-101-AC6 must run first. The order lives in
//! `mcpbridge::stop_before_restart`; the command only supplies the argument check, the listener, and the restart.

mod common;

use std::cell::Cell;

use common::*;
use mcpbridge::{Listener, ToolError};
use serde_json::json;

fn listening(dir: &std::path::Path) -> (Listener, Raw) {
    let (relay, _) = FakeRelay::echo();
    let (_, sink) = status_log();
    let ep = test_endpoint(dir);
    let l = Listener::start(&ep, dir, relay, sink).expect("listening starts");
    let mut raw = Raw::connect(&ep).unwrap();
    let token = read_token(dir);
    let (nonce, reply) = raw.hello(&token);
    assert_welcome(&reply, &token, &nonce);
    (l, raw)
}

fn endpoint_gone(dir: &std::path::Path) -> bool {
    let ep = test_endpoint(dir);
    let socket_gone = match &ep {
        mcpbridge::Endpoint::Unix(p) => !p.exists(),
        mcpbridge::Endpoint::Pipe(_) => true,
    };
    socket_gone && !dir.join("mcp-token").exists() && mcpbridge::connect(&ep).is_err()
}

// @covers US-101-AC6
#[test]
fn us_101_ac6_relaunch_stops_listening_and_removes_socket_and_token_before_the_restart_runs() {
    let dir = temp_dir("relaunch");
    let (l, client) = listening(&dir);
    let mut slot = Some(l);
    let restarted = Cell::new(false);
    let out: Result<&str, ToolError> = mcpbridge::stop_before_restart(Ok(vec!["/w/a.fountain".to_string()]), || slot.take(), |args| {
        // At the moment the restart runs, the connection is closed and nothing is left behind.
        assert_eq!(args, vec!["/w/a.fountain".to_string()]);
        assert!(endpoint_gone(&dir), "socket and token removed before the restart");
        restarted.set(true);
        "restarted"
    });
    assert_eq!(out.unwrap(), "restarted");
    assert!(restarted.get());
    assert!(slot.is_none());
    assert_eq!(client.recv().unwrap(), json!({"type": "closing", "code": "disabled"}));
    assert_eq!(client.recv(), None);
}

// @covers US-101-AC6
#[test]
fn us_101_ac6_a_refused_relaunch_neither_stops_listening_nor_restarts() {
    let dir = temp_dir("relaunch-refused");
    let (l, mut client) = listening(&dir);
    let mut slot = Some(l);
    let restarted = Cell::new(false);
    let refused = mcpbridge::ToolError::new(mcpbridge::ErrorCode::InvalidInput, "not granted");
    let out = mcpbridge::stop_before_restart(Err::<Vec<String>, _>(refused.clone()), || slot.take(), |_| restarted.set(true));
    assert_eq!(out.unwrap_err(), refused);
    assert!(!restarted.get());
    // Still listening: the listener is untouched and the client still gets answers.
    assert!(slot.is_some());
    assert!(dir.join("mcp-token").exists());
    client.send(&json!({"type": "call", "id": 1, "tool": "read_script", "args": {}})).unwrap();
    assert_eq!(client.recv().unwrap()["id"], 1);
    slot.take().unwrap().stop();
}

// @covers US-101-AC6
#[test]
fn us_101_ac6_relaunch_with_listening_off_just_restarts() {
    let out: Result<u8, ToolError> = mcpbridge::stop_before_restart(Ok(()), || None, |()| 7);
    assert_eq!(out.unwrap(), 7);
}
