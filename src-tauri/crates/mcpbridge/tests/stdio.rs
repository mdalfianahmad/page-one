//! The MCP stdio server (CONTRACTS.md 11.5, 11.6): `run_stdio` with in-memory streams and a fake connector.

mod common;

use common::*;
use serde_json::{json, Value};
use std::collections::BTreeSet;

const INSTRUCTIONS: &str = "Page One is a screenwriting app. These tools read the script open in Page One and suggest edits. Suggestions do not change the script unless the writer has turned on \"Let AI write without asking\" in Page One: otherwise the writer reviews each one in Page One and accepts or rejects it. When that setting is on, each suggest tool applies its edit at once (one undo step) and returns status \"applied\". Read a scene first and pass its hash as baseHash; a suggestion against text that has changed is refused or marked stale. save_script saves the open script and new_script starts a new one; the writer names it in Page One's save dialog.";

fn argv(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

// @covers US-102-AC1
#[test]
fn us_102_ac1_mcp_mode_is_chosen_only_by_an_exact_mcp_argument_after_the_program() {
    assert!(mcpbridge::is_mcp_invocation(&argv(&["page-one", "--mcp"])));
    assert!(mcpbridge::is_mcp_invocation(&argv(&["/Applications/Page One.app/Contents/MacOS/page-one", "-psn_0_1", "--mcp"])));
    assert!(!mcpbridge::is_mcp_invocation(&argv(&["page-one"])));
    assert!(!mcpbridge::is_mcp_invocation(&argv(&["--mcp"])), "the program itself is not an argument");
    assert!(!mcpbridge::is_mcp_invocation(&argv(&["page-one", "--mcp=1"])));
    assert!(!mcpbridge::is_mcp_invocation(&argv(&["page-one", "--MCP"])));
    assert!(!mcpbridge::is_mcp_invocation(&argv(&["page-one", "script.fountain"])));
}

// @covers US-102-AC1
#[test]
fn us_102_ac1_one_json_rpc_message_per_line_on_stdout_diagnostics_on_stderr_and_end_of_input_exits_0() {
    let mut conn = FakeConnector::ok(json!({"text": "INT. KITCHEN - NIGHT", "hash": HASH, "sceneCount": 1}));
    let input = [
        request(1, "initialize", json!({"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})),
        "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}\n".to_string(),
        request(2, "tools/list", json!({})),
        call(3, "read_script", json!({})),
        "garbage\n".to_string(),
        request(4, "ping", json!({})),
    ]
    .concat();
    let r = run(&input, &mut conn);
    assert_eq!(r.code, 0, "end of input exits 0");
    let msgs = r.messages();
    assert_eq!(msgs.len(), 5, "one reply per request and one for the parse error, none for the notification");
    for m in &msgs {
        assert_eq!(m["jsonrpc"], "2.0");
        assert!(m.get("result").is_some() ^ m.get("error").is_some(), "a response: {m}");
    }
    assert!(r.stdout.ends_with('\n') && r.stdout.lines().count() == 5, "one message per line");
    assert_eq!(msgs.iter().map(|m| m["id"].clone()).collect::<Vec<_>>(), vec![json!(1), json!(2), json!(3), Value::Null, json!(4)]);
    assert!(!r.stderr.is_empty(), "diagnostics go to standard error");
    assert!(!r.stdout.contains("page-one --mcp:"), "no diagnostics on standard output");
}

// @covers US-102-AC1
#[test]
fn us_102_ac1_empty_input_exits_0_with_no_output() {
    let mut conn = FakeConnector::ok(json!({}));
    let r = run("", &mut conn);
    assert_eq!((r.code, r.stdout.as_str()), (0, ""));
}

// @covers US-102-AC2
#[test]
fn us_102_ac2_initialize_echoes_a_supported_protocol_version_else_the_latest_and_needs_no_app() {
    for v in ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] {
        let mut conn = FakeConnector::err(mcpbridge::ToolError { code: mcpbridge::ErrorCode::AppUnavailable, message: "x".into() });
        let r = run(&request(1, "initialize", json!({"protocolVersion": v, "capabilities": {}})), &mut conn);
        assert_eq!(r.reply(json!(1))["result"]["protocolVersion"], v);
        assert!(conn.calls.is_empty(), "initialize never reaches the app");
    }
    for params in [json!({"protocolVersion": "1999-01-01"}), json!({}), json!({"protocolVersion": 5})] {
        let mut conn = FakeConnector::ok(json!({}));
        let r = run(&request(7, "initialize", params), &mut conn);
        assert_eq!(r.reply(json!(7))["result"]["protocolVersion"], "2025-11-25");
    }
    assert_eq!(mcpbridge::SUPPORTED_PROTOCOL_VERSIONS, ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);
}

// @covers US-102-AC2
#[test]
fn us_102_ac2_initialize_result_has_capabilities_server_info_and_the_suggestions_instructions() {
    let mut conn = FakeConnector::ok(json!({}));
    let r = run(&request(1, "initialize", json!({"protocolVersion": "2025-11-25"})), &mut conn);
    let result = &r.reply(json!(1))["result"];
    assert_eq!(result["capabilities"], json!({"tools": {"listChanged": false}}));
    assert_eq!(result["serverInfo"]["name"], "page-one");
    assert_eq!(result["serverInfo"]["version"], "9.9.9-test");
    assert_eq!(result["instructions"], INSTRUCTIONS);
    let text = result["instructions"].as_str().unwrap();
    assert!(text.contains("Suggestions do not change the script") && text.contains("accepts or rejects"));
    assert!(conn.calls.is_empty());
}

/// Backticked names in a CONTRACTS.md 11.6 table cell.
fn ticked(cell: &str) -> BTreeSet<String> {
    cell.split('`').skip(1).step_by(2).map(str::to_string).collect()
}

fn contract_tools() -> Vec<(String, BTreeSet<String>)> {
    let contracts = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../CONTRACTS.md")).unwrap();
    let start = contracts.find("### 11.6 Tools").unwrap();
    let end = contracts.find("### 11.7").unwrap();
    contracts[start..end]
        .lines()
        .filter(|l| l.starts_with("| `"))
        .map(|l| {
            let cells: Vec<&str> = l.split('|').collect();
            let name = cells[1].trim().trim_matches('`').to_string();
            (name, ticked(cells[2]))
        })
        .collect()
}

fn keys(v: &Value) -> BTreeSet<String> {
    v.as_object().map(|o| o.keys().cloned().collect()).unwrap_or_default()
}

fn set(list: &[&str]) -> BTreeSet<String> {
    list.iter().map(|s| s.to_string()).collect()
}

// @covers US-102-AC3
// @covers US-112-AC1
// @covers US-113-AC6
#[test]
fn us_102_ac3_tools_list_returns_exactly_the_contract_tools_with_schemas_and_needs_no_app() {
    let mut conn = FakeConnector::ok(json!({}));
    let r = run(&request(1, "tools/list", json!({})), &mut conn);
    assert!(conn.calls.is_empty(), "tools/list never reaches the app");
    let result = r.reply(json!(1))["result"].clone();
    assert_eq!(result, mcpbridge::tools_list());
    let tools = result["tools"].as_array().expect("tools array").clone();
    let names: Vec<&str> = tools.iter().map(|t| t["name"].as_str().unwrap()).collect();
    assert_eq!(names, TOOLS);

    let contract = contract_tools();
    assert_eq!(contract.iter().map(|(n, _)| n.as_str()).collect::<Vec<_>>(), TOOLS, "the test reads the same twelve from CONTRACTS.md");
    let required: [(&str, &[&str]); 12] = [
        ("get_script_summary", &[]),
        ("read_scene", &[]),
        ("read_script", &[]),
        ("list_suggestions", &[]),
        ("suggest_scene_body", &["sceneId", "baseHash", "body"]),
        ("suggest_new_scene", &["heading", "body"]),
        ("suggest_scene_summary", &["sceneId", "baseHash", "summary"]),
        ("suggest_beat", &["title"]),
        ("suggest_scene_heading", &["sceneId", "baseHash", "heading"]),
        ("suggest_title_page", &[]),
        ("save_script", &[]),
        ("new_script", &[]),
    ];
    let outputs: [(&str, &[&str]); 12] = [
        ("get_script_summary", &["title", "pageCount", "wordCount", "emptyBeats", "pendingSuggestions", "scenes", "beats"]),
        ("read_scene", &["id", "number", "heading", "hash", "text"]),
        ("read_script", &["text", "hash", "sceneCount"]),
        ("list_suggestions", &["suggestions"]),
        ("suggest_scene_body", &["suggestionId", "status"]),
        ("suggest_new_scene", &["suggestionId", "status"]),
        ("suggest_scene_summary", &["suggestionId", "status"]),
        ("suggest_beat", &["suggestionId", "status"]),
        ("suggest_scene_heading", &["suggestionId", "status"]),
        ("suggest_title_page", &["suggestionId", "status"]),
        ("save_script", &["status"]),
        ("new_script", &["status"]),
    ];
    for (i, t) in tools.iter().enumerate() {
        let name = names[i];
        let desc = t["description"].as_str().unwrap_or("");
        assert!(desc.len() > 20, "{name} has a description");
        let input = &t["inputSchema"];
        assert_eq!(input["type"], "object", "{name}");
        assert_eq!(input["additionalProperties"], false, "{name}");
        let props = keys(&input["properties"]);
        let expected = if contract[i].1.contains("none") || contract[i].1.is_empty() { BTreeSet::new() } else { contract[i].1.clone() };
        assert_eq!(props, expected, "{name} input properties match CONTRACTS.md 11.6");
        let req: BTreeSet<String> = input.get("required").and_then(|r| r.as_array()).map(|a| a.iter().map(|v| v.as_str().unwrap().to_string()).collect()).unwrap_or_default();
        assert_eq!(req, set(required[i].1), "{name} required");
        let output = &t["outputSchema"];
        assert_eq!(output["type"], "object", "{name}");
        assert_eq!(keys(&output["properties"]), set(outputs[i].1), "{name} output properties");
        if name.starts_with("suggest_") {
            assert!(desc.to_lowercase().contains("suggest") && desc.contains("accept"), "{name} says it only proposes: {desc}");
        }
    }
    let summary = &tools[0]["outputSchema"]["properties"];
    assert_eq!(keys(&summary["scenes"]["items"]["properties"]), set(&["id", "number", "heading", "summary", "storyline", "fixed", "beatId", "page", "length", "hash"]));
    // US-113-AC6: each scene says whether it is fixed in place.
    assert_eq!(summary["scenes"]["items"]["properties"]["fixed"]["type"], "boolean");
    assert_eq!(keys(&summary["beats"]["items"]["properties"]), set(&["id", "number", "title", "description", "status", "length", "sceneIds"]));
    let info = &tools[3]["outputSchema"]["properties"]["suggestions"]["items"]["properties"];
    assert_eq!(keys(info), set(&["id", "kind", "status", "label", "sceneId", "beatId", "note"]));
}

fn error_code(m: &Value) -> i64 {
    m["error"]["code"].as_i64().unwrap_or_else(|| panic!("not an error: {m}"))
}

// @covers US-102-AC5
#[test]
fn us_102_ac5_malformed_input_gets_the_json_rpc_errors() {
    let mut conn = FakeConnector::ok(json!({}));
    let lines = [
        "this is not json",                                             // -32700, id null
        "[{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}]",         // batch array: -32600, id null
        "\"a string\"",                                                 // not a request: -32600, id null
        "{\"jsonrpc\":\"2.0\",\"id\":2}",                               // no method: -32600
        "{\"jsonrpc\":\"1.0\",\"id\":3,\"method\":\"ping\"}",           // wrong version: -32600
        "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"resources/list\"}", // unknown method: -32601
        "{\"jsonrpc\":\"2.0\",\"id\":5,\"method\":\"tools/call\",\"params\":{\"name\":\"delete_script\",\"arguments\":{}}}", // -32602
        "{\"jsonrpc\":\"2.0\",\"id\":6,\"method\":\"tools/call\",\"params\":{\"arguments\":{}}}", // no name: -32602
    ];
    let r = run(&(lines.join("\n") + "\n"), &mut conn);
    let msgs = r.messages();
    assert_eq!(msgs.len(), 8);
    let got: Vec<(Value, i64)> = msgs.iter().map(|m| (m["id"].clone(), error_code(m))).collect();
    assert_eq!(
        got,
        vec![
            (Value::Null, -32700),
            (Value::Null, -32600),
            (Value::Null, -32600),
            (json!(2), -32600),
            (json!(3), -32600),
            (json!(4), -32601),
            (json!(5), -32602),
            (json!(6), -32602),
        ]
    );
    assert!(conn.calls.is_empty(), "nothing reached the app");
    assert_eq!(r.code, 0);
}

// @covers US-102-AC5
#[test]
fn us_102_ac5_a_line_over_1_mib_gets_32600_and_is_discarded_then_the_next_line_is_answered() {
    let mut conn = FakeConnector::ok(json!({}));
    let big = format!("{{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\",\"params\":{{\"pad\":\"{}\"}}}}\n", "x".repeat(mcpbridge::limits::MAX_MCP_LINE_BYTES));
    assert!(big.len() > mcpbridge::limits::MAX_MCP_LINE_BYTES);
    let input = big + &request(2, "ping", json!({}));
    let r = run(&input, &mut conn);
    let msgs = r.messages();
    assert_eq!(msgs.len(), 2, "{}", r.stdout.chars().take(300).collect::<String>());
    assert_eq!((msgs[0]["id"].clone(), error_code(&msgs[0])), (Value::Null, -32600), "the oversized line is not parsed, so its id is unknown");
    assert_eq!(msgs[1], json!({"jsonrpc": "2.0", "id": 2, "result": {}}));
    // A line of exactly the limit (newline excluded) is still read.
    let pad = mcpbridge::limits::MAX_MCP_LINE_BYTES - "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"ping\",\"params\":{\"pad\":\"\"}}".len();
    let exact = format!("{{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"ping\",\"params\":{{\"pad\":\"{}\"}}}}\n", "y".repeat(pad));
    assert_eq!(exact.len() - 1, mcpbridge::limits::MAX_MCP_LINE_BYTES);
    let r = run(&exact, &mut conn);
    assert_eq!(r.messages(), vec![json!({"jsonrpc": "2.0", "id": 3, "result": {}})]);
}

// @covers US-102-AC5
#[test]
fn us_102_ac5_notifications_get_no_reply_and_ping_returns_empty_object() {
    let mut conn = FakeConnector::ok(json!({}));
    let input = [
        "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}\n",
        "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/cancelled\",\"params\":{\"requestId\":1}}\n",
        "{\"jsonrpc\":\"2.0\",\"method\":\"something/else\"}\n",
        "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"params\":{\"name\":\"read_script\",\"arguments\":{}}}\n",
        "\n",
        "{\"jsonrpc\":\"2.0\",\"id\":\"p-1\",\"method\":\"ping\"}\r\n",
    ]
    .concat();
    let r = run(&input, &mut conn);
    assert_eq!(r.messages(), vec![json!({"jsonrpc": "2.0", "id": "p-1", "result": {}})]);
    assert!(conn.calls.is_empty(), "a tools/call sent as a notification is not run");
}

/// Standard base64 (RFC 4648, with padding) decoder for the test only.
fn b64_decode(text: &str) -> Vec<u8> {
    const ABC: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = Vec::new();
    let (mut acc, mut bits) = (0u32, 0u32);
    for c in text.bytes().filter(|&c| c != b'=') {
        let v = ABC.iter().position(|&a| a == c).expect("base64 alphabet") as u32;
        acc = (acc << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    out
}

// @covers US-102-AC10
#[test]
fn us_102_ac10_server_info_carries_the_page_one_title_and_app_icon() {
    let icon = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../icons/128x128@2x.png")).unwrap();
    for version in ["2025-11-25", "2024-11-05"] {
        let mut conn = FakeConnector::ok(json!({}));
        let r = run(&request(1, "initialize", json!({"protocolVersion": version})), &mut conn);
        let info = &r.reply(json!(1))["result"]["serverInfo"];
        assert_eq!(info["title"], "Page One");
        let icons = info["icons"].as_array().expect("icons");
        assert_eq!(icons.len(), 1);
        assert_eq!(icons[0]["mimeType"], "image/png");
        assert_eq!(icons[0]["sizes"], json!(["256x256"]));
        let src = icons[0]["src"].as_str().unwrap();
        let data = src.strip_prefix("data:image/png;base64,").expect("PNG data URI");
        assert_eq!(b64_decode(data), icon);
    }
}
