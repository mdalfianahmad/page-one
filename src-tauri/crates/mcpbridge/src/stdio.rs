//! The MCP server on standard input and output (CONTRACTS.md 11.5): newline-delimited JSON-RPC 2.0.
//! Standard output carries only protocol messages; the diagnostic stream carries error codes, tool
//! names, and counts, never arguments or results. Nothing here panics on a closed stream.

use std::io::{self, BufRead, Write};

use serde_json::{json, Value};

use crate::limits::MAX_MCP_LINE_BYTES;
use crate::{tools, Connector, ToolError, SUPPORTED_PROTOCOL_VERSIONS};

pub const INSTRUCTIONS: &str = "Page One is a screenwriting app. These tools read the script open in Page One and suggest edits. Suggestions do not change the script unless the writer has turned on \"Let AI write without asking\" in Page One: otherwise the writer reviews each one in Page One and accepts or rejects it. When that setting is on, each suggest tool applies its edit at once (one undo step) and returns status \"applied\". Read a scene first and pass its hash as baseHash; a suggestion against text that has changed is refused or marked stale. save_script saves the open script and new_script starts a new one; the writer names it in Page One's save dialog.";

const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMS: i64 = -32602;

pub(crate) enum Line {
    Text(Vec<u8>),
    TooLong(usize),
    Eof,
}

/// Reads one line (without its `\n`). A line longer than `max` bytes is consumed to its end and
/// reported as `TooLong` with its length; nothing past the limit is kept in memory.
pub(crate) fn read_line_limited(r: &mut impl BufRead, max: usize) -> io::Result<Line> {
    let mut acc: Vec<u8> = Vec::new();
    let mut total = 0usize;
    let mut any = false;
    loop {
        let buf = match r.fill_buf() {
            Ok(b) => b,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        };
        if buf.is_empty() {
            return Ok(if !any {
                Line::Eof
            } else if total > max {
                Line::TooLong(total)
            } else {
                Line::Text(acc)
            });
        }
        any = true;
        let (chunk, done) = match buf.iter().position(|&b| b == b'\n') {
            Some(i) => (&buf[..i], Some(i + 1)),
            None => (buf, None),
        };
        total += chunk.len();
        if total <= max {
            acc.extend_from_slice(chunk);
        } else if !acc.is_empty() {
            acc = Vec::new();
        }
        let used = done.unwrap_or(buf.len());
        r.consume(used);
        if done.is_some() {
            return Ok(if total > max { Line::TooLong(total) } else { Line::Text(acc) });
        }
    }
}

fn error(id: Value, code: i64, message: &str) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": message}})
}

fn result(id: Value, result: Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": result})
}

/// The `tools/call` result for a tool's outcome (CONTRACTS.md 11.5).
pub fn call_result(outcome: &Result<Value, ToolError>) -> Value {
    match outcome {
        Ok(v) => json!({
            "content": [{"type": "text", "text": serde_json::to_string(v).unwrap_or_default()}],
            "structuredContent": v,
            "isError": false
        }),
        Err(e) => json!({"content": [{"type": "text", "text": format!("{}: {}", e.code.as_str(), e.message)}], "isError": true}),
    }
}

/// The app icon, shown by MCP clients that display server icons (US-102-AC10, MCP 2025-11-25 `Icon`).
const ICON_PNG: &[u8] = include_bytes!("../../../icons/128x128@2x.png");

fn server_icon() -> Value {
    json!({"src": format!("data:image/png;base64,{}", base64(ICON_PNG)), "mimeType": "image/png", "sizes": ["256x256"]})
}

/// Standard base64 with padding (RFC 4648). Kept here so the crate needs no new dependency (US-101-AC3).
fn base64(bytes: &[u8]) -> String {
    const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (u32::from(chunk[0]) << 16) | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8) | u32::from(*chunk.get(2).unwrap_or(&0));
        for i in 0..4 {
            if i <= chunk.len() {
                out.push(ABC[((n >> (18 - 6 * i)) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

fn initialize(params: Option<&Value>, app_version: &str) -> Value {
    let asked = params.and_then(|p| p.get("protocolVersion")).and_then(|v| v.as_str());
    let version = match asked {
        Some(v) if SUPPORTED_PROTOCOL_VERSIONS.contains(&v) => v,
        _ => SUPPORTED_PROTOCOL_VERSIONS[0],
    };
    json!({
        "protocolVersion": version,
        "capabilities": {"tools": {"listChanged": false}},
        "serverInfo": {"name": "page-one", "title": "Page One", "version": app_version, "icons": [server_icon()]},
        "instructions": INSTRUCTIONS
    })
}

struct Session<'a, D: Write> {
    diag: D,
    conn: &'a mut dyn Connector,
    app_version: &'a str,
    calls: u64,
}

impl<D: Write> Session<'_, D> {
    fn note(&mut self, what: &str) {
        // Errors on the diagnostic stream are ignored: it is never needed for the protocol.
        let _ = writeln!(self.diag, "page-one --mcp: {what}");
        let _ = self.diag.flush();
    }

    /// The reply to one line, or `None` (a notification).
    fn handle(&mut self, line: &[u8]) -> Option<Value> {
        let msg: Value = match serde_json::from_slice(line) {
            Ok(v) => v,
            Err(_) => {
                self.note("parse error");
                return Some(error(Value::Null, PARSE_ERROR, "Parse error"));
            }
        };
        let Some(obj) = msg.as_object() else {
            self.note("invalid request");
            return Some(error(Value::Null, INVALID_REQUEST, "Invalid Request"));
        };
        let id = match obj.get("id") {
            None => None,
            Some(v @ (Value::String(_) | Value::Number(_))) => Some(v.clone()),
            Some(_) => {
                self.note("invalid request");
                return Some(error(Value::Null, INVALID_REQUEST, "Invalid Request"));
            }
        };
        let method = obj.get("method").and_then(|m| m.as_str());
        let Some(method) = method.filter(|_| obj.get("jsonrpc").and_then(|v| v.as_str()) == Some("2.0")) else {
            self.note("invalid request");
            return Some(error(id.unwrap_or(Value::Null), INVALID_REQUEST, "Invalid Request"));
        };
        // A notification gets no reply, whatever its method.
        let id = id?;
        let params = obj.get("params");
        Some(match method {
            "initialize" => {
                self.note("initialize");
                result(id, initialize(params, self.app_version))
            }
            "ping" => result(id, json!({})),
            "tools/list" => result(id, tools::tools_list()),
            "tools/call" => {
                let name = params.and_then(|p| p.get("name")).and_then(|n| n.as_str());
                let Some(name) = name.filter(|n| tools::is_tool(n)) else {
                    self.note("tools/call: unknown tool");
                    return Some(error(id, INVALID_PARAMS, "Unknown tool"));
                };
                let args = params.and_then(|p| p.get("arguments")).cloned().unwrap_or_else(|| json!({}));
                self.calls += 1;
                let outcome = tools::validate(name, &args).and_then(|()| self.conn.call(name, &args));
                match &outcome {
                    Ok(_) => self.note(&format!("tools/call {name}: ok")),
                    Err(e) => self.note(&format!("tools/call {name}: {}", e.code.as_str())),
                }
                result(id, call_result(&outcome))
            }
            _ => {
                self.note("unknown method");
                error(id, METHOD_NOT_FOUND, "Method not found")
            }
        })
    }
}

fn send(output: &mut impl Write, msg: &Value) -> io::Result<()> {
    let text = serde_json::to_string(msg).map_err(io::Error::other)?;
    writeln!(output, "{text}")?;
    output.flush()
}

/// Runs the MCP server until end of input. Returns 0 at end of input, 1 when standard output or
/// standard input fails.
pub fn run_stdio(mut input: impl BufRead, mut output: impl Write, diag: impl Write, conn: &mut dyn Connector, app_version: &str) -> i32 {
    let mut s = Session { diag, conn, app_version, calls: 0 };
    loop {
        let reply = match read_line_limited(&mut input, MAX_MCP_LINE_BYTES) {
            Ok(Line::Eof) => {
                s.note(&format!("end of input after {} calls", s.calls));
                return 0;
            }
            Ok(Line::TooLong(n)) => {
                s.note(&format!("line of {n} bytes discarded"));
                Some(error(Value::Null, INVALID_REQUEST, "Invalid Request: line too long"))
            }
            Ok(Line::Text(mut line)) => {
                if line.last() == Some(&b'\r') {
                    line.pop();
                }
                if line.iter().all(u8::is_ascii_whitespace) {
                    None
                } else {
                    s.handle(&line)
                }
            }
            Err(_) => {
                s.note("standard input failed");
                return 1;
            }
        };
        if let Some(reply) = reply {
            if send(&mut output, &reply).is_err() {
                s.note("standard output failed");
                return 1;
            }
        }
    }
}
