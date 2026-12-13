//! US-102-AC6: arguments that do not match the tool's input schema return `invalid_input` naming the
//! property, and nothing is sent to the app.

mod common;

use common::*;
use mcpbridge::ErrorCode;
use serde_json::{json, Value};

/// Runs one `tools/call` through the stdio server; returns (result, calls that reached the app).
fn through_stdio(tool: &str, args: Value) -> (Value, usize) {
    let mut conn = FakeConnector::ok(json!({"suggestionId": "a1", "status": "pending"}));
    let r = run(&call(1, tool, args), &mut conn);
    (r.reply(json!(1))["result"].clone(), conn.calls.len())
}

fn assert_invalid(tool: &str, args: Value, prop: &str) {
    let direct = mcpbridge::validate(tool, &args).expect_err(&format!("{tool} {args} is refused"));
    assert_eq!(direct.code, ErrorCode::InvalidInput, "{tool} {args}");
    assert!(direct.message.starts_with(&format!("{prop}:")), "{tool} {args}: message names {prop}: {}", direct.message);
    let (result, calls) = through_stdio(tool, args.clone());
    assert_eq!(result["isError"], true, "{tool} {args}");
    let text = result["content"][0]["text"].as_str().unwrap();
    assert!(text.starts_with(&format!("invalid_input: {prop}:")), "{tool} {args}: {text}");
    assert!(result.get("structuredContent").is_none());
    assert_eq!(calls, 0, "{tool} {args}: nothing is sent to the app");
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_valid_arguments_pass_and_reach_the_app() {
    for tool in TOOLS {
        assert_eq!(mcpbridge::validate(tool, &valid_args(tool)), Ok(()), "{tool}");
        let (result, calls) = through_stdio(tool, valid_args(tool));
        assert_eq!((result["isError"].clone(), calls), (json!(false), 1), "{tool}");
    }
    let ok = [
        ("read_scene", json!({"number": 3})),
        ("suggest_new_scene", json!({"atBeatId": "b-7", "heading": "INT. HALL - DAY", "body": "", "summary": "s"})),
        ("suggest_beat", json!({"title": "Catalyst"})),
        ("suggest_beat", json!({"title": "Catalyst", "beforeBeatId": "b_3", "description": "d", "note": ""})),
        // maxLength counts Unicode scalar values, not bytes.
        ("suggest_scene_heading", json!({"sceneId": "s1", "baseHash": HASH, "heading": "É".repeat(200)})),
        ("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH, "body": "😀".repeat(65536)})),
    ];
    for (tool, args) in ok {
        assert_eq!(mcpbridge::validate(tool, &args), Ok(()), "{tool} {args}");
    }
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_wrong_type_is_invalid_input_naming_the_property() {
    assert_invalid("read_scene", json!({"sceneId": 5}), "sceneId");
    assert_invalid("read_scene", json!({"number": "3"}), "number");
    assert_invalid("read_scene", json!({"number": 1.5}), "number");
    assert_invalid("read_scene", json!({"number": 0}), "number");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH, "body": ["x"]}), "body");
    assert_invalid("suggest_beat", json!({"title": "T", "beforeBeatId": 3}), "beforeBeatId");
    assert_invalid("suggest_scene_summary", json!({"sceneId": "s1", "baseHash": HASH, "summary": null}), "summary");
    assert_invalid("get_script_summary", json!([]), "arguments");
    assert_invalid("read_script", json!("x"), "arguments");
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_missing_required_is_invalid_input_naming_the_property() {
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH}), "body");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "body": ""}), "baseHash");
    assert_invalid("suggest_scene_heading", json!({"baseHash": HASH, "heading": "H"}), "sceneId");
    assert_invalid("suggest_beat", json!({}), "title");
    assert_invalid("suggest_new_scene", json!({"atBeatId": "b1", "heading": "H"}), "body");
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_over_a_length_limit_is_invalid_input_naming_the_property() {
    assert_invalid("suggest_scene_heading", json!({"sceneId": "s1", "baseHash": HASH, "heading": "H".repeat(201)}), "heading");
    assert_invalid("suggest_scene_heading", json!({"sceneId": "s1", "baseHash": HASH, "heading": ""}), "heading");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH, "body": "x".repeat(65537)}), "body");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH, "body": "", "note": "n".repeat(281)}), "note");
    assert_invalid("suggest_scene_summary", json!({"sceneId": "s1", "baseHash": HASH, "summary": "s".repeat(501)}), "summary");
    assert_invalid("suggest_beat", json!({"title": "T", "description": "d".repeat(1001)}), "description");
    assert_invalid("suggest_beat", json!({"title": "T".repeat(201)}), "title");
    assert_invalid("read_scene", json!({"sceneId": "a".repeat(33)}), "sceneId");
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_extra_property_and_pattern_failures_are_invalid_input_naming_the_property() {
    assert_invalid("read_script", json!({"path": "/etc/passwd"}), "path");
    assert_invalid("read_scene", json!({"sceneId": "s1", "extra": true}), "extra");
    assert_invalid("read_scene", json!({"sceneId": "bad id!"}), "sceneId");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": HASH.to_uppercase(), "body": ""}), "baseHash");
    assert_invalid("suggest_scene_body", json!({"sceneId": "s1", "baseHash": "abc", "body": ""}), "baseHash");
    assert_invalid("suggest_scene_heading", json!({"sceneId": "s1", "baseHash": HASH, "heading": "INT. A\nINT. B"}), "heading");
    assert_invalid("suggest_beat", json!({"title": "One\rTwo"}), "title");
    assert_invalid("suggest_beat", json!({"title": "T", "beforeBeatId": "no spaces"}), "beforeBeatId");
}

// @covers US-102-AC6
#[test]
fn us_102_ac6_exactly_one_and_with_base_hash_are_checked_after_the_schema() {
    assert_invalid("read_scene", json!({}), "sceneId");
    assert_invalid("read_scene", json!({"sceneId": "s1", "number": 1}), "sceneId");
    assert_invalid("suggest_new_scene", json!({"heading": "H", "body": ""}), "afterSceneId");
    assert_invalid("suggest_new_scene", json!({"afterSceneId": "s1", "atBeatId": "b1", "baseHash": HASH, "heading": "H", "body": ""}), "afterSceneId");
    assert_invalid("suggest_new_scene", json!({"afterSceneId": "s1", "heading": "H", "body": ""}), "baseHash");
    assert_invalid("suggest_new_scene", json!({"atBeatId": "b1", "baseHash": HASH, "heading": "H", "body": ""}), "baseHash");
}
