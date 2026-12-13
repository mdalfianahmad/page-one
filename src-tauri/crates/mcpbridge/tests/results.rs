//! US-102-AC8 (tool results) and US-107-AC2 (standard error of `--mcp` holds no script text).

mod common;

use common::*;
use mcpbridge::{ErrorCode, ToolError};
use serde_json::{json, Value};

const SCRIPT_TEXT: &str = "INT. DINER - NIGHT\n\nMara slides the envelope across the counter.\n\nMARA\nYou kept it.";

// @covers US-102-AC8
#[test]
fn us_102_ac8_success_returns_structured_content_and_the_same_json_as_one_text_item() {
    let output = json!({"id": "b4", "number": 2, "heading": "INT. DINER - NIGHT", "hash": HASH, "text": SCRIPT_TEXT});
    let mut conn = FakeConnector::ok(output.clone());
    let r = run(&call(1, "read_scene", json!({"sceneId": "b4"})), &mut conn);
    let result = r.reply(json!(1))["result"].clone();
    assert_eq!(result["isError"], false);
    assert_eq!(result["structuredContent"], output);
    let content = result["content"].as_array().unwrap();
    assert_eq!(content.len(), 1, "one content item");
    assert_eq!(content[0]["type"], "text");
    let parsed: Value = serde_json::from_str(content[0]["text"].as_str().unwrap()).unwrap();
    assert_eq!(parsed, output, "the text item is the same JSON");
    assert_eq!(conn.calls, vec![("read_scene".to_string(), json!({"sceneId": "b4"}))], "the validated arguments are relayed unchanged");
}

// @covers US-102-AC8
#[test]
fn us_102_ac8_an_app_error_returns_is_error_with_code_colon_message() {
    for (code, wire) in [(ErrorCode::StaleBase, "stale_base"), (ErrorCode::NotFound, "not_found"), (ErrorCode::NoScript, "no_script"), (ErrorCode::LimitReached, "limit_reached")] {
        let mut conn = FakeConnector::err(ToolError::new(code, "The scene changed since you read it."));
        let r = run(&call(9, "suggest_scene_body", valid_args("suggest_scene_body")), &mut conn);
        let result = r.reply(json!(9))["result"].clone();
        assert_eq!(result, json!({"content": [{"type": "text", "text": format!("{wire}: The scene changed since you read it.")}], "isError": true}));
    }
}

// @covers US-107-AC2
#[test]
fn us_107_ac2_standard_error_holds_only_codes_tool_names_and_counts_never_arguments_or_results() {
    let secret_arg = "Mara slides the envelope across the counter.";
    let secret_note = "cut the second line, it repeats";
    let secret_result = "You kept it.";
    let mut ok = FakeConnector::ok(json!({"text": SCRIPT_TEXT, "hash": HASH, "sceneCount": 1}));
    let mut failing = FakeConnector::err(ToolError::new(ErrorCode::StaleBase, "stale"));
    let body_args = json!({"sceneId": "b4", "baseHash": HASH, "body": secret_arg, "note": secret_note});
    let input = [
        request(1, "initialize", json!({"protocolVersion": "2025-11-25", "clientInfo": {"name": "client", "version": "1"}})),
        call(2, "read_script", json!({})),
        call(3, "suggest_scene_body", body_args.clone()),
        // Refused by the schema: the over-long value and the bad property name must not leak either.
        call(4, "suggest_scene_heading", json!({"sceneId": "b4", "baseHash": HASH, "heading": format!("{secret_arg}\n")})),
        call(5, "read_scene", json!({"sceneId": "b4", secret_note: 1})),
        call(6, secret_arg, json!({})),
        format!("{{\"jsonrpc\":\"2.0\",\"id\":7,\"method\":\"{secret_note}\"}}\n"),
        format!("not json {secret_arg}\n"),
    ]
    .concat();
    let mut stderr = String::new();
    for conn in [&mut ok as &mut dyn mcpbridge::Connector, &mut failing] {
        let r = run(&input, conn);
        assert!(r.stdout.contains(secret_result) || r.stdout.contains("stale_base"), "the run did see the text");
        stderr.push_str(&r.stderr);
    }
    assert!(stderr.contains("read_script") && stderr.contains("suggest_scene_body"), "tool names are logged: {stderr}");
    assert!(stderr.contains("stale_base") && stderr.contains("invalid_input"), "error codes are logged: {stderr}");
    for secret in [secret_arg, secret_note, secret_result, "Mara", "envelope", "INT. DINER", HASH, "client"] {
        assert!(!stderr.contains(secret), "standard error contains {secret:?}: {stderr}");
    }
    // Every line is the fixed prefix and one of the fixed event shapes.
    for line in stderr.lines() {
        let event = line.strip_prefix("page-one --mcp: ").unwrap_or_else(|| panic!("unexpected line {line}"));
        let allowed = event == "initialize"
            || event == "parse error"
            || event == "invalid request"
            || event == "unknown method"
            || event == "tools/call: unknown tool"
            || (event.starts_with("end of input after ") && event.ends_with(" calls"))
            || TOOLS.iter().any(|t| event.starts_with(&format!("tools/call {t}: ")) && event.split(": ").nth(1).is_some_and(|c| c.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')));
        assert!(allowed, "unexpected diagnostic {event:?}");
    }
}
