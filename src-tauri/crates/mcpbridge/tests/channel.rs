//! The local channel (CONTRACTS.md 11.4): the listener with a fake relay and a real socket or pipe,
//! and the client the `--mcp` process uses.

mod common;

use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};

use common::*;
use mcpbridge::{ChannelClient, Connector, ErrorCode, Listener, ListenerOptions, ToolError};
use serde_json::{json, Value};

fn start(dir: &std::path::Path, relay: FakeRelay) -> Listener {
    let (_, sink) = status_log();
    Listener::start(&test_endpoint(dir), dir, relay, sink).expect("listening starts")
}

fn welcome(ep: &mcpbridge::Endpoint, token: &str) -> Raw {
    let mut raw = Raw::connect(ep).expect("connect");
    let (nonce, reply) = raw.hello(token);
    assert_welcome(&reply, token, &nonce);
    raw
}

// ---- US-101-AC4: token and handshake -----------------------------------------------

// @covers US-101-AC4
#[test]
fn us_101_ac4_each_start_writes_a_new_64_hex_token_and_stop_removes_it() {
    let dir = temp_dir("token");
    let mut seen = Vec::new();
    for _ in 0..3 {
        let (relay, _) = FakeRelay::echo();
        let l = start(&dir, relay);
        let token = read_token(&dir);
        assert_eq!(token.len(), 64, "{token}");
        assert!(token.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)), "lower-case hex");
        assert!(!seen.contains(&token), "a new token each time listening starts");
        seen.push(token);
        l.stop();
        assert!(!dir.join("mcp-token").exists());
    }
}

// @covers US-101-AC4
#[test]
fn us_101_ac4_a_correct_hello_gets_a_welcome_with_the_app_proof_and_calls_are_relayed() {
    let dir = temp_dir("hello");
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let ep = test_endpoint(&dir);
    let token = read_token(&dir);
    let mut raw = welcome(&ep, &token);
    raw.send(&json!({"type": "call", "id": 7, "tool": "read_scene", "args": {"number": 2}})).unwrap();
    assert_eq!(raw.recv().unwrap(), json!({"type": "result", "id": 7, "ok": {"tool": "read_scene", "args": {"number": 2}}}));
    assert_eq!(calls.lock().unwrap().clone(), vec![("read_scene".to_string(), json!({"number": 2}))]);
    // Proofs are the contract's formulas over fileio::sha256_hex.
    assert_eq!(mcpbridge::client_proof("t", "n"), fileio::sha256_hex(b"page-one-mcp/1 client t n"));
    assert_eq!(mcpbridge::app_proof("t", "n"), fileio::sha256_hex(b"page-one-mcp/1 app t n"));
    let nonce = mcpbridge::new_nonce();
    assert!(nonce.len() == 64 && nonce != mcpbridge::new_nonce());
    l.stop();
}

// @covers US-101-AC4
#[test]
fn us_101_ac4_a_wrong_proof_is_refused_with_auth_failed_and_nothing_is_relayed() {
    let dir = temp_dir("auth");
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let ep = test_endpoint(&dir);
    for proof_token in ["0".repeat(64), read_token(&dir).to_uppercase()] {
        let mut raw = Raw::connect(&ep).unwrap();
        let nonce = mcpbridge::new_nonce();
        raw.send(&json!({"type": "hello", "protocol": 1, "nonce": nonce, "proof": mcpbridge::client_proof(&proof_token, &nonce)})).unwrap();
        // A call sent right behind the bad hello must not be relayed either.
        let _ = raw.send(&json!({"type": "call", "id": 1, "tool": "read_script", "args": {}}));
        let reply = raw.recv().unwrap();
        assert_eq!((reply["type"].clone(), reply["code"].clone()), (json!("refused"), json!("auth_failed")), "{reply}");
        assert_eq!(raw.recv(), None, "the connection closes");
    }
    // The client with a token from somewhere else gets app_unavailable, and the app saw nothing.
    let elsewhere = temp_dir("auth-other");
    std::fs::write(elsewhere.join("mcp-token"), "1".repeat(64)).unwrap();
    let mut client = ChannelClient::new(ep.clone(), &elsewhere);
    assert_eq!(client.call("read_script", &json!({})).unwrap_err().code, ErrorCode::AppUnavailable);
    assert!(calls.lock().unwrap().is_empty(), "the fake relay records nothing");
    l.stop();
}

// @covers US-101-AC4
#[test]
fn us_101_ac4_a_first_message_that_is_not_a_version_1_hello_is_refused_with_protocol() {
    let dir = temp_dir("proto");
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let ep = test_endpoint(&dir);
    let token = read_token(&dir);
    let nonce = mcpbridge::new_nonce();
    for first in [
        json!({"type": "call", "id": 1, "tool": "read_script", "args": {}}),
        json!({"type": "hello", "protocol": 2, "nonce": nonce, "proof": mcpbridge::client_proof(&token, &nonce)}),
        json!({"type": "hello", "protocol": 1, "nonce": "short", "proof": mcpbridge::client_proof(&token, "short")}),
    ] {
        let mut raw = Raw::connect(&ep).unwrap();
        raw.send(&first).unwrap();
        let reply = raw.recv().unwrap();
        assert_eq!((reply["type"].clone(), reply["code"].clone()), (json!("refused"), json!("protocol")), "{first} -> {reply}");
        assert_eq!(raw.recv(), None);
    }
    assert!(calls.lock().unwrap().is_empty());
    l.stop();
}

// @covers US-101-AC4
#[cfg(unix)]
#[test]
fn us_101_ac4_a_client_rejects_a_server_whose_welcome_proof_does_not_match() {
    use std::io::{BufRead, BufReader, Write};
    use std::os::unix::net::UnixListener;
    let dir = temp_dir("squat");
    let ep = test_endpoint(&dir);
    let mcpbridge::Endpoint::Unix(path) = &ep else { unreachable!() };
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(dir.join("mcp-token"), "a".repeat(64)).unwrap();
    // A squatting server that does not know the token answers with a made-up proof.
    let squatter = UnixListener::bind(path).unwrap();
    let (seen_tx, seen_rx) = mpsc::channel();
    std::thread::spawn(move || {
        for conn in squatter.incoming().take(2) {
            let mut conn = conn.unwrap();
            let mut line = String::new();
            BufReader::new(conn.try_clone().unwrap()).read_line(&mut line).unwrap();
            let hello: Value = serde_json::from_str(&line).unwrap();
            let _ = writeln!(conn, "{}", json!({"type": "welcome", "protocol": 1, "proof": mcpbridge::app_proof(&"b".repeat(64), hello["nonce"].as_str().unwrap())}));
            let mut rest = String::new();
            let n = BufReader::new(conn).read_line(&mut rest).unwrap_or(0);
            seen_tx.send(n).unwrap();
        }
    });
    let mut client = ChannelClient::new(ep.clone(), &dir);
    let e = client.call("read_script", &json!({})).unwrap_err();
    assert_eq!(e.code, ErrorCode::AppUnavailable);
    assert!(e.message.contains("Allow AI assistants"), "{}", e.message);
    assert_eq!(seen_rx.recv_timeout(Duration::from_secs(5)).unwrap(), 0, "no call was sent to the squatter");
}

// ---- US-101-AC5: stale socket, in_use ------------------------------------------------

// @covers US-101-AC5
#[cfg(unix)]
#[test]
fn us_101_ac5_a_socket_file_left_by_a_crash_is_removed_and_replaced() {
    use std::os::unix::net::UnixListener;
    let dir = temp_dir("stale");
    let ep = test_endpoint(&dir);
    let mcpbridge::Endpoint::Unix(path) = &ep else { unreachable!() };
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    drop(UnixListener::bind(path).unwrap()); // the file stays; connecting to it is refused
    assert!(path.exists() && std::os::unix::net::UnixStream::connect(path).is_err());
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let mut client = ChannelClient::new(ep.clone(), &dir);
    assert_eq!(client.call("read_script", &json!({})).unwrap()["tool"], "read_script");
    assert_eq!(calls.lock().unwrap().len(), 1);
    l.stop();
}

// @covers US-101-AC5
#[test]
fn us_101_ac5_when_another_instance_listens_starting_fails_with_in_use_and_it_keeps_answering() {
    let dir = temp_dir("inuse");
    let ep = test_endpoint(&dir);
    let (relay, calls) = FakeRelay::echo();
    let first = start(&dir, relay);
    let token_before = read_token(&dir);

    let (relay2, calls2) = FakeRelay::echo();
    let (_, sink) = status_log();
    let e = Listener::start(&ep, &dir, relay2, sink).err().expect("the second start fails");
    assert_eq!(e.code, ErrorCode::InUse);
    assert!(!e.message.is_empty(), "the error text goes back to the webview");
    assert_eq!(read_token(&dir), token_before, "the running instance's token is untouched");

    let mut client = ChannelClient::new(ep.clone(), &dir);
    assert_eq!(client.call("read_scene", &json!({"number": 1})).unwrap()["tool"], "read_scene", "the running instance keeps answering");
    assert_eq!(calls.lock().unwrap().len(), 1);
    assert!(calls2.lock().unwrap().is_empty());
    first.stop();
}

// ---- US-101-AC6: turning off and quitting --------------------------------------------

// @covers US-101-AC6
#[test]
fn us_101_ac6_stopping_answers_in_flight_calls_with_disabled_closes_every_connection_and_removes_files() {
    let dir = temp_dir("stop");
    let ep = test_endpoint(&dir);
    let (entered_tx, entered_rx) = mpsc::channel::<()>();
    let entered_tx = Mutex::new(entered_tx);
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let release_rx = Mutex::new(release_rx);
    let calls = Arc::new(Mutex::new(Vec::new()));
    let relay = FakeRelay {
        calls: calls.clone(),
        answer: Box::new(move |_, _| {
            entered_tx.lock().unwrap().send(()).unwrap();
            let _ = release_rx.lock().unwrap().recv_timeout(Duration::from_secs(10));
            Ok(json!({"late": true}))
        }),
    };
    let (statuses, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let token = read_token(&dir);
    let mut busy = welcome(&ep, &token);
    let idle = welcome(&ep, &token);
    busy.send(&json!({"type": "call", "id": 3, "tool": "read_script", "args": {}})).unwrap();
    entered_rx.recv_timeout(Duration::from_secs(5)).expect("the call reached the relay");
    assert_eq!(l.clients(), 2);

    let t = Instant::now();
    l.stop();
    assert!(t.elapsed() < Duration::from_secs(3), "stop does not wait for the webview");
    assert_eq!(busy.recv().unwrap(), json!({"type": "result", "id": 3, "error": {"code": "disabled", "message": busy_message()}}));
    assert_eq!(busy.recv().unwrap(), json!({"type": "closing", "code": "disabled"}));
    assert_eq!(busy.recv(), None, "closed");
    assert_eq!(idle.recv().unwrap(), json!({"type": "closing", "code": "disabled"}));
    assert_eq!(idle.recv(), None, "closed");
    let _ = release_tx.send(());

    assert!(!dir.join("mcp-token").exists(), "token removed");
    if let mcpbridge::Endpoint::Unix(p) = &ep {
        assert!(!p.exists(), "socket file removed");
    }
    assert!(mcpbridge::connect(&ep).is_err());
    let counts: Vec<usize> = statuses.lock().unwrap().iter().map(|s| s.clients).collect();
    assert_eq!(counts.first(), Some(&1));
    assert!(counts.contains(&2));
}

fn busy_message() -> String {
    "Listening stopped while the call was in flight.".to_string()
}

// @covers US-101-AC6
#[test]
fn us_101_ac6_the_client_reports_disabled_for_a_call_in_flight_when_listening_stops() {
    let dir = temp_dir("stop2");
    let ep = test_endpoint(&dir);
    let (entered_tx, entered_rx) = mpsc::channel::<()>();
    let entered_tx = Mutex::new(entered_tx);
    let relay = FakeRelay {
        calls: Arc::new(Mutex::new(Vec::new())),
        answer: Box::new(move |_, _| {
            entered_tx.lock().unwrap().send(()).unwrap();
            std::thread::sleep(Duration::from_secs(3));
            Ok(json!({}))
        }),
    };
    let (_, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let ep2 = ep.clone();
    let dir2 = dir.clone();
    let caller = std::thread::spawn(move || ChannelClient::new(ep2, &dir2).call("read_script", &json!({})));
    entered_rx.recv_timeout(Duration::from_secs(5)).unwrap();
    l.stop();
    let outcome = caller.join().unwrap();
    assert_eq!(code_of(&outcome), Some(ErrorCode::Disabled));
}

// ---- US-101-AC7: at most 4 clients ----------------------------------------------------

// @covers US-101-AC7
#[test]
fn us_101_ac7_a_fifth_client_is_refused_with_busy_and_a_slot_frees_when_one_leaves() {
    let dir = temp_dir("busy");
    let ep = test_endpoint(&dir);
    let (relay, calls) = FakeRelay::echo();
    let (statuses, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let token = read_token(&dir);
    let mut four: Vec<Raw> = (0..mcpbridge::limits::MAX_CLIENTS).map(|_| welcome(&ep, &token)).collect();
    assert_eq!(l.clients(), 4);
    let mut fifth = Raw::connect(&ep).unwrap();
    let (_, reply) = fifth.hello(&token);
    let reply = reply.unwrap();
    assert_eq!((reply["type"].clone(), reply["code"].clone()), (json!("refused"), json!("busy")), "{reply}");
    assert_eq!(fifth.recv(), None);
    assert_eq!(l.clients(), 4);
    // The four keep working.
    four[3].send(&json!({"type": "call", "id": 1, "tool": "read_script", "args": {}})).unwrap();
    assert_eq!(four[3].recv().unwrap()["id"], 1);
    assert_eq!(calls.lock().unwrap().len(), 1);
    assert_eq!(statuses.lock().unwrap().last().unwrap().clients, 4);
    // One leaves; a new one is welcome.
    drop(four.pop());
    let t = Instant::now();
    while l.clients() != 3 && t.elapsed() < Duration::from_secs(5) {
        std::thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(l.clients(), 3);
    let _again = welcome(&ep, &token);
    l.stop();
}

// ---- US-101-AC8: frame limit and validation in the server ------------------------------

// @covers US-101-AC8
#[test]
fn us_101_ac8_a_frame_over_256_kib_gets_too_large_closes_and_relays_nothing() {
    let dir = temp_dir("large");
    let ep = test_endpoint(&dir);
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let token = read_token(&dir);
    let mut raw = welcome(&ep, &token);
    let frame = json!({"type": "call", "id": 1, "tool": "suggest_scene_body", "args": {"sceneId": "s1", "baseHash": HASH, "body": "x".repeat(mcpbridge::limits::MAX_FRAME_IN_BYTES)}}).to_string();
    assert!(frame.len() > mcpbridge::limits::MAX_FRAME_IN_BYTES);
    let _ = raw.send_line(&frame);
    assert_eq!(raw.recv().unwrap(), json!({"type": "closing", "code": "too_large"}));
    assert_eq!(raw.recv(), None, "the connection closes");
    assert!(calls.lock().unwrap().is_empty(), "nothing is relayed");
    // A frame of exactly the limit is read.
    let mut ok = welcome(&ep, &token);
    let empty = json!({"type": "call", "id": 2, "tool": "suggest_scene_body", "args": {"sceneId": "s1", "baseHash": HASH, "body": ""}}).to_string();
    let body_len = mcpbridge::limits::MAX_FRAME_IN_BYTES - empty.len();
    let at_limit = json!({"type": "call", "id": 2, "tool": "suggest_scene_body", "args": {"sceneId": "s1", "baseHash": HASH, "body": "x".repeat(body_len)}}).to_string();
    assert_eq!(at_limit.len(), mcpbridge::limits::MAX_FRAME_IN_BYTES);
    ok.send_line(&at_limit).unwrap();
    let reply = ok.recv().unwrap();
    assert_eq!((reply["type"].clone(), reply["id"].clone()), (json!("result"), json!(2)), "read and answered (the body is over its schema length)");
    assert_eq!(reply["error"]["code"], "invalid_input");
    // The client side reports too_large for an over-long call.
    let mut client = ChannelClient::new(ep.clone(), &dir);
    let big = json!({"sceneId": "s1", "baseHash": HASH, "body": "\u{1}".repeat(60_000)});
    let t = Instant::now();
    assert_eq!(client.call("suggest_scene_body", &big).unwrap_err().code, ErrorCode::TooLarge);
    assert!(t.elapsed() < Duration::from_secs(2));
    assert!(calls.lock().unwrap().is_empty());
    // The refusal costs nothing else: the same client's next call goes through.
    assert_eq!(client.call("read_script", &json!({})).unwrap()["tool"], "read_script");
    assert_eq!(calls.lock().unwrap().len(), 1);
    l.stop();
}

// @covers US-101-AC8
#[test]
fn us_101_ac8_the_server_validates_arguments_against_the_schema_whatever_the_client() {
    let dir = temp_dir("validate");
    let ep = test_endpoint(&dir);
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    let token = read_token(&dir);
    let mut raw = welcome(&ep, &token);
    let cases = [
        (json!({"type": "call", "id": 1, "tool": "read_scene", "args": {"sceneId": 5}}), "invalid_input", Some("sceneId")),
        (json!({"type": "call", "id": 2, "tool": "suggest_scene_body", "args": {"sceneId": "s1", "baseHash": HASH}}), "invalid_input", Some("body")),
        (json!({"type": "call", "id": 3, "tool": "read_script", "args": {"path": "/etc/passwd"}}), "invalid_input", Some("path")),
        (json!({"type": "call", "id": 4, "tool": "suggest_beat", "args": {"title": "T".repeat(201)}}), "invalid_input", Some("title")),
        (json!({"type": "call", "id": 5, "tool": "delete_everything", "args": {}}), "unknown_tool", None),
    ];
    for (frame, code, prop) in cases {
        raw.send(&frame).unwrap();
        let reply = raw.recv().unwrap();
        assert_eq!(reply["id"], frame["id"]);
        assert_eq!(reply["error"]["code"], code, "{reply}");
        if let Some(p) = prop {
            assert!(reply["error"]["message"].as_str().unwrap().starts_with(&format!("{p}:")), "{reply}");
        }
    }
    assert!(calls.lock().unwrap().is_empty(), "nothing invalid is relayed");
    raw.send(&json!({"type": "call", "id": 6, "tool": "read_scene", "args": {"sceneId": "s1"}})).unwrap();
    assert_eq!(raw.recv().unwrap()["ok"]["tool"], "read_scene");
    assert_eq!(calls.lock().unwrap().len(), 1);
    l.stop();
}

// ---- US-102-AC4: app not running, or setting off ----------------------------------------

fn assert_app_unavailable(r: &Result<Value, ToolError>) {
    let e = r.as_ref().unwrap_err();
    assert_eq!(e.code, ErrorCode::AppUnavailable);
    assert!(e.message.contains("Open Page One") && e.message.contains("\"Allow AI assistants\""), "{}", e.message);
}

// @covers US-102-AC4
#[test]
fn us_102_ac4_with_the_app_not_running_or_the_setting_off_every_call_returns_app_unavailable_within_2_s() {
    let dir = temp_dir("unavail");
    let ep = test_endpoint(&dir);
    let mut client = ChannelClient::new(ep.clone(), &dir);
    // Not running: no endpoint, no token.
    for tool in TOOLS {
        let t = Instant::now();
        let r = client.call(tool, &valid_args(tool));
        assert!(t.elapsed() < Duration::from_secs(2), "{tool} took {:?}", t.elapsed());
        assert_app_unavailable(&r);
    }
    // Setting turned off after being on: the endpoint is gone again.
    let (relay, _) = FakeRelay::echo();
    let l = start(&dir, relay);
    assert!(client.call("read_script", &json!({})).is_ok());
    l.stop();
    let t = Instant::now();
    assert_app_unavailable(&client.call("read_script", &json!({})));
    assert!(t.elapsed() < Duration::from_secs(2));

    // Through the stdio server: isError, the text starts app_unavailable:, and the process keeps running.
    let input = [call(1, "read_script", json!({})), call(2, "get_script_summary", json!({})), request(3, "ping", json!({}))].concat();
    let r = run(&input, &mut client);
    for id in [1, 2] {
        let result = r.reply(json!(id))["result"].clone();
        assert_eq!(result["isError"], true);
        let text = result["content"][0]["text"].as_str().unwrap();
        assert!(text.starts_with("app_unavailable: ") && text.contains("Allow AI assistants"), "{text}");
    }
    assert_eq!(r.reply(json!(3))["result"], json!({}), "still running after the failed calls");
    assert_eq!(r.code, 0);
}

// @covers US-102-AC4
#[test]
fn us_102_ac4_the_client_reconnects_once_after_listening_restarts() {
    let dir = temp_dir("reconnect");
    let ep = test_endpoint(&dir);
    let mut client = ChannelClient::new(ep.clone(), &dir);
    let (relay, _) = FakeRelay::echo();
    let l = start(&dir, relay);
    assert!(client.call("read_script", &json!({})).is_ok());
    l.stop();
    let (relay, calls) = FakeRelay::echo();
    let l = start(&dir, relay);
    assert_eq!(client.call("read_script", &json!({})).unwrap()["tool"], "read_script", "the kept connection is replaced");
    assert_eq!(calls.lock().unwrap().len(), 1, "relayed exactly once");
    l.stop();
}

// ---- US-102-AC7: timeout ------------------------------------------------------------------

// @covers US-102-AC7
#[test]
fn us_102_ac7_a_call_the_app_does_not_answer_in_time_returns_timeout_with_an_injected_timeout() {
    assert_eq!(mcpbridge::limits::CALL_TIMEOUT_MS, 5000);
    assert_eq!(ListenerOptions::default().call_timeout, Duration::from_millis(5000));
    let dir = temp_dir("timeout");
    let ep = test_endpoint(&dir);
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let release_rx = Mutex::new(release_rx);
    let calls = Arc::new(Mutex::new(Vec::new()));
    let relay = FakeRelay {
        calls: calls.clone(),
        answer: Box::new(move |tool, _| {
            if tool == "read_script" {
                // Never answers in time: waits for the test to release it.
                let _ = release_rx.lock().unwrap().recv_timeout(Duration::from_secs(10));
                return Ok(json!({"late": true}));
            }
            Ok(json!({"tool": tool}))
        }),
    };
    let (_, sink) = status_log();
    let options = ListenerOptions { call_timeout: Duration::from_millis(150), ..ListenerOptions::default() };
    let l = Listener::start_with(&ep, &dir, relay, sink, options).unwrap();
    let mut client = ChannelClient::new(ep.clone(), &dir);
    let t = Instant::now();
    let r = client.call("read_script", &json!({}));
    assert!(t.elapsed() < Duration::from_secs(2), "the injected timeout is used, not 5 s: {:?}", t.elapsed());
    assert_eq!(code_of(&r), Some(ErrorCode::Timeout));
    // The late answer is dropped; the next call on the same connection gets its own answer.
    release_tx.send(()).unwrap();
    assert_eq!(client.call("read_scene", &json!({"number": 1})).unwrap(), json!({"tool": "read_scene"}));
    assert_eq!(calls.lock().unwrap().len(), 2);
    l.stop();
}

// ---- Hardening: per-connection call queue and unauthenticated connections ---------------

// @covers US-101-AC7
#[test]
fn us_101_ac7_calls_beyond_the_per_connection_limit_get_busy_at_once_and_are_never_relayed() {
    use mcpbridge::limits::MAX_CALLS_IN_FLIGHT;
    assert_eq!(MAX_CALLS_IN_FLIGHT, 16);
    let dir = temp_dir("queue");
    let ep = test_endpoint(&dir);
    let (entered_tx, entered_rx) = mpsc::channel::<()>();
    let entered_tx = Mutex::new(entered_tx);
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let release_rx = Mutex::new(release_rx);
    let calls = Arc::new(Mutex::new(Vec::new()));
    let relay = FakeRelay {
        calls: calls.clone(),
        answer: Box::new(move |_, args| {
            if args["number"] == 1 {
                entered_tx.lock().unwrap().send(()).unwrap();
                let _ = release_rx.lock().unwrap().recv_timeout(Duration::from_secs(10));
            }
            Ok(json!({"n": args["number"]}))
        }),
    };
    let (_, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let token = read_token(&dir);
    let mut raw = welcome(&ep, &token);
    let extra = 4;
    for n in 1..=(MAX_CALLS_IN_FLIGHT + extra) as u32 {
        raw.send(&json!({"type": "call", "id": n, "tool": "read_scene", "args": {"number": n}})).unwrap();
        if n == 1 {
            entered_rx.recv_timeout(Duration::from_secs(5)).expect("the first call reached the relay");
        }
    }
    // The calls over the limit are answered busy while the first is still in flight.
    for n in (MAX_CALLS_IN_FLIGHT + 1)..=(MAX_CALLS_IN_FLIGHT + extra) {
        let reply = raw.recv().unwrap();
        assert_eq!((reply["id"].clone(), reply["error"]["code"].clone()), (json!(n), json!("busy")), "{reply}");
    }
    assert_eq!(calls.lock().unwrap().len(), 1, "only the first call has reached the relay");
    release_tx.send(()).unwrap();
    // The accepted calls are then answered in order, and the refused ones were never relayed.
    for n in 1..=MAX_CALLS_IN_FLIGHT {
        assert_eq!(raw.recv().unwrap(), json!({"type": "result", "id": n, "ok": {"n": n}}));
    }
    assert_eq!(calls.lock().unwrap().len(), MAX_CALLS_IN_FLIGHT);
    // The connection is still usable.
    raw.send(&json!({"type": "call", "id": 99, "tool": "read_scene", "args": {"number": 2}})).unwrap();
    assert_eq!(raw.recv().unwrap(), json!({"type": "result", "id": 99, "ok": {"n": 2}}));
    l.stop();
}

// @covers US-101-AC7
#[test]
fn us_101_ac7_connections_without_a_hello_are_capped_refused_busy_and_dropped_after_the_handshake_timeout() {
    use mcpbridge::limits::MAX_HANDSHAKING;
    assert_eq!(MAX_HANDSHAKING, 4);
    assert_eq!(ListenerOptions::default().connect_timeout, Duration::from_millis(mcpbridge::limits::CONNECT_TIMEOUT_MS));
    let dir = temp_dir("pending");
    let ep = test_endpoint(&dir);
    let (relay, calls) = FakeRelay::echo();
    let (_, sink) = status_log();
    let options = ListenerOptions { connect_timeout: Duration::from_millis(400), ..ListenerOptions::default() };
    let l = Listener::start_with(&ep, &dir, relay, sink, options).unwrap();
    let token = read_token(&dir);
    // A connected client is not affected by silent connections.
    let mut client = welcome(&ep, &token);
    let silent: Vec<Raw> = (0..MAX_HANDSHAKING).map(|_| Raw::connect(&ep).unwrap()).collect();
    // Give the accept loop time to take all of them.
    std::thread::sleep(Duration::from_millis(100));
    // One more is refused busy at once, without waiting for its hello.
    let over = Raw::connect(&ep).unwrap();
    let t = Instant::now();
    let reply = over.recv().unwrap();
    assert!(t.elapsed() < Duration::from_millis(300), "refused at once: {:?}", t.elapsed());
    assert_eq!((reply["type"].clone(), reply["code"].clone()), (json!("refused"), json!("busy")), "{reply}");
    assert_eq!(over.recv(), None, "closed");
    client.send(&json!({"type": "call", "id": 1, "tool": "read_script", "args": {}})).unwrap();
    assert_eq!(client.recv().unwrap()["id"], 1);
    // The silent ones are closed once the handshake timeout passes; a new client is then welcome.
    for s in &silent {
        assert_eq!(s.recv(), None, "a connection with no hello is closed after the handshake timeout");
    }
    let _again = welcome(&ep, &token);
    assert_eq!(calls.lock().unwrap().len(), 1);
    l.stop();
}
