//! Shared helpers for the mcpbridge crate tests.
#![allow(dead_code)]

use mcpbridge::{Connector, ToolError};
use serde_json::{json, Value};

/// A connector that records every call and answers with a fixed outcome.
pub struct FakeConnector {
    pub calls: Vec<(String, Value)>,
    pub answer: Result<Value, ToolError>,
}

impl FakeConnector {
    pub fn ok(v: Value) -> Self {
        Self { calls: Vec::new(), answer: Ok(v) }
    }
    pub fn err(e: ToolError) -> Self {
        Self { calls: Vec::new(), answer: Err(e) }
    }
}

impl Connector for FakeConnector {
    fn call(&mut self, tool: &str, args: &Value) -> Result<Value, ToolError> {
        self.calls.push((tool.to_string(), args.clone()));
        self.answer.clone()
    }
}

pub struct Run {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
}

impl Run {
    /// Every standard output line, parsed. Panics if a line is not JSON.
    pub fn messages(&self) -> Vec<Value> {
        self.stdout.lines().map(|l| serde_json::from_str(l).unwrap_or_else(|_| panic!("stdout line is not JSON: {l}"))).collect()
    }
    pub fn reply(&self, id: Value) -> Value {
        self.messages().into_iter().find(|m| m["id"] == id).unwrap_or_else(|| panic!("no reply with id {id}: {}", self.stdout))
    }
}

pub fn run(input: &str, conn: &mut dyn Connector) -> Run {
    let mut out = Vec::new();
    let mut err = Vec::new();
    let code = mcpbridge::run_stdio(input.as_bytes(), &mut out, &mut err, conn, "9.9.9-test");
    Run { code, stdout: String::from_utf8(out).unwrap(), stderr: String::from_utf8(err).unwrap() }
}

pub fn request(id: u64, method: &str, params: Value) -> String {
    format!("{}\n", json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}))
}

pub fn call(id: u64, tool: &str, args: Value) -> String {
    request(id, "tools/call", json!({"name": tool, "arguments": args}))
}

pub const HASH: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

/// The nine tools, in CONTRACTS.md 11.6 order.
pub const TOOLS: [&str; 9] = [
    "get_script_summary",
    "read_scene",
    "read_script",
    "list_suggestions",
    "suggest_scene_body",
    "suggest_new_scene",
    "suggest_scene_summary",
    "suggest_beat",
    "suggest_scene_heading",
];

/// A valid argument object for each tool.
pub fn valid_args(tool: &str) -> Value {
    match tool {
        "read_scene" => json!({"sceneId": "b12"}),
        "suggest_scene_body" => json!({"sceneId": "b12", "baseHash": HASH, "body": "She waits.", "note": "tighter"}),
        "suggest_new_scene" => json!({"afterSceneId": "b12", "baseHash": HASH, "heading": "INT. HALL - NIGHT", "body": ""}),
        "suggest_scene_summary" => json!({"sceneId": "b12", "baseHash": HASH, "summary": "A wait."}),
        "suggest_beat" => json!({"title": "Midpoint", "beforeBeatId": null}),
        "suggest_scene_heading" => json!({"sceneId": "b12", "baseHash": HASH, "heading": "EXT. ROOF - DAY"}),
        _ => json!({}),
    }
}
