//! US-112: the writing tools (`suggest_title_page`, `save_script`, `new_script`) and the direct-write
//! setting as the MCP server presents them. The server knows nothing of the setting; it only says what
//! the app will do and validates the new tools' arguments before relaying.

mod common;

use common::*;
use mcpbridge::ErrorCode;
use serde_json::{json, Value};

fn tool(name: &str) -> Value {
    mcpbridge::tools_list()["tools"].as_array().unwrap().iter().find(|t| t["name"] == name).cloned().unwrap_or_else(|| panic!("{name} is listed"))
}

fn through_stdio(tool: &str, args: Value) -> (Value, usize) {
    let mut conn = FakeConnector::ok(json!({"status": "saved"}));
    let r = run(&call(1, tool, args), &mut conn);
    (r.reply(json!(1))["result"].clone(), conn.calls.len())
}

fn assert_invalid(tool: &str, args: Value, prop: &str) {
    let direct = mcpbridge::validate(tool, &args).expect_err(&format!("{tool} {args} is refused"));
    assert_eq!(direct.code, ErrorCode::InvalidInput, "{tool} {args}");
    assert!(direct.message.starts_with(&format!("{prop}:")), "{tool} {args}: message names {prop}: {}", direct.message);
    let (result, calls) = through_stdio(tool, args.clone());
    assert_eq!(result["isError"], true, "{tool} {args}");
    assert!(result["content"][0]["text"].as_str().unwrap().starts_with(&format!("invalid_input: {prop}:")), "{tool} {args}");
    assert_eq!(calls, 0, "{tool} {args}: nothing is sent to the app");
}

// @covers US-112-AC1
#[test]
fn us_112_ac1_the_twelve_tools_end_with_the_three_writing_tools_and_suggest_results_may_be_applied() {
    let names: Vec<String> = mcpbridge::tools_list()["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap().to_string()).collect();
    assert_eq!(names, TOOLS);
    assert_eq!(&names[9..], ["suggest_title_page", "save_script", "new_script"]);
    assert_eq!(mcpbridge::TOOL_NAMES, TOOLS);

    let title = tool("suggest_title_page");
    let props: Vec<&str> = title["inputSchema"]["properties"].as_object().unwrap().keys().map(String::as_str).collect();
    for p in ["title", "credit", "author", "source", "copyright", "contact", "note"] {
        assert!(props.contains(&p), "suggest_title_page has {p}");
    }
    assert_eq!(props.len(), 7);
    for p in ["title", "credit", "author", "source", "copyright", "contact"] {
        assert_eq!(title["inputSchema"]["properties"][p]["maxLength"], 500, "{p}");
    }
    assert_eq!(tool("save_script")["inputSchema"]["properties"], json!({}));
    assert_eq!(tool("save_script")["outputSchema"]["properties"]["status"]["enum"], json!(["saved"]));
    assert_eq!(tool("new_script")["inputSchema"]["properties"]["beats"]["type"], "string");
    assert_eq!(tool("new_script")["outputSchema"]["properties"]["status"]["enum"], json!(["waiting_for_writer"]));

    for name in TOOLS.iter().filter(|n| n.starts_with("suggest_")) {
        let t = tool(name);
        assert_eq!(t["outputSchema"]["properties"]["status"]["enum"], json!(["pending", "applied"]), "{name}");
        let desc = t["description"].as_str().unwrap();
        assert!(desc.contains("Let AI write without asking") && desc.contains("applied"), "{name}: {desc}");
        assert!(desc.contains("accept"), "{name}: by default it still waits for the writer");
    }
    let list_kinds = &tool("list_suggestions")["outputSchema"]["properties"]["suggestions"]["items"]["properties"]["kind"]["enum"];
    assert!(list_kinds.as_array().unwrap().contains(&json!("title_page")));
}

// @covers US-112-AC2
#[test]
fn us_112_ac2_the_new_tools_arguments_are_validated_before_relaying() {
    for (tool, args) in [
        ("suggest_title_page", json!({"title": "A"})),
        ("suggest_title_page", json!({"contact": "Line one\nLine two", "note": "why"})),
        ("suggest_title_page", json!({"copyright": ""})),
        ("suggest_title_page", json!({"author": "É".repeat(500)})),
        ("save_script", json!({})),
        ("new_script", json!({})),
        ("new_script", json!({"beats": "free"})),
    ] {
        assert_eq!(mcpbridge::validate(tool, &args), Ok(()), "{tool} {args}");
        let (result, calls) = through_stdio(tool, args.clone());
        assert_eq!((result["isError"].clone(), calls), (json!(false), 1), "{tool} {args}");
    }
    assert_invalid("suggest_title_page", json!({}), "title");
    assert_invalid("suggest_title_page", json!({"note": "only a note"}), "title");
    assert_invalid("suggest_title_page", json!({"title": "x".repeat(501)}), "title");
    assert_invalid("suggest_title_page", json!({"contact": "x".repeat(501)}), "contact");
    assert_invalid("suggest_title_page", json!({"author": "Two\nlines"}), "author");
    assert_invalid("suggest_title_page", json!({"title": "A", "draft": "2"}), "draft");
    assert_invalid("suggest_title_page", json!({"title": 5}), "title");
    assert_invalid("save_script", json!({"path": "/tmp/x.fountain"}), "path");
    assert_invalid("new_script", json!({"beats": "story spine"}), "beats");
    assert_invalid("new_script", json!({"beats": "free", "name": "x"}), "name");
}

// @covers US-112-AC3
#[test]
fn us_112_ac3_instructions_say_suggestions_wait_unless_the_writer_lets_ai_write_and_name_the_new_tools() {
    let mut conn = FakeConnector::ok(json!({}));
    let r = run(&request(1, "initialize", json!({"protocolVersion": "2025-11-25"})), &mut conn);
    let text = r.reply(json!(1))["result"]["instructions"].as_str().unwrap().to_string();
    assert!(text.contains("Suggestions do not change the script unless the writer has turned on \"Let AI write without asking\""), "{text}");
    assert!(text.contains("accepts or rejects"));
    assert!(text.contains("save_script") && text.contains("new_script"));
}
