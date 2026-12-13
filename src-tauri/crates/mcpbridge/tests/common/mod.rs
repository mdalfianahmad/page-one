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

/// The twelve tools, in CONTRACTS.md 11.6 order.
pub const TOOLS: [&str; 12] = [
    "get_script_summary",
    "read_scene",
    "read_script",
    "list_suggestions",
    "suggest_scene_body",
    "suggest_new_scene",
    "suggest_scene_summary",
    "suggest_beat",
    "suggest_scene_heading",
    "suggest_title_page",
    "save_script",
    "new_script",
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
        "suggest_title_page" => json!({"title": "The Late Shift", "contact": "Maya\nmaya@example.com"}),
        "new_script" => json!({"beats": "story-spine"}),
        _ => json!({}),
    }
}

// ---- channel helpers ---------------------------------------------------------------

use std::io::{BufRead, BufReader, Write as _};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

use mcpbridge::{Endpoint, ErrorCode as Code, Relay, Status};

/// A fresh, empty folder for one test (short, so a socket path inside stays under 104 bytes).
pub fn temp_dir(tag: &str) -> PathBuf {
    static N: AtomicUsize = AtomicUsize::new(0);
    let n = N.fetch_add(1, Ordering::SeqCst);
    let base = if cfg!(target_os = "macos") { PathBuf::from("/tmp") } else { std::env::temp_dir() };
    let d = base.join(format!("mb-{tag}-{}-{n}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

pub fn folders_in(dir: &Path) -> fileio::Folders {
    let s = dir.to_string_lossy().into_owned();
    fileio::Folders { snapshots: format!("{s}/snapshots"), log: format!("{s}/logs"), settings: s }
}

/// The endpoint for this machine's platform in `dir` (Windows: a pipe name unique to the test).
pub fn test_endpoint(dir: &Path) -> Endpoint {
    let platform = if cfg!(windows) {
        fileio::Platform::Windows
    } else if cfg!(target_os = "macos") {
        fileio::Platform::MacOs
    } else {
        fileio::Platform::Linux
    };
    let local = dir.to_string_lossy().into_owned();
    mcpbridge::endpoint(&folders_in(dir), platform, move |k| if k == "LOCALAPPDATA" { Some(local.clone()) } else { None }).expect("endpoint")
}

pub type Calls = Arc<Mutex<Vec<(String, Value)>>>;
pub type Answer = Box<dyn Fn(&str, &Value) -> Result<Value, ToolError> + Send + Sync>;

/// Records each relayed call and answers with `answer(tool, args)`.
pub struct FakeRelay {
    pub calls: Calls,
    pub answer: Answer,
}

impl FakeRelay {
    pub fn echo() -> (Self, Calls) {
        let calls = Arc::new(Mutex::new(Vec::new()));
        (Self { calls: calls.clone(), answer: Box::new(|tool, args| Ok(json!({"tool": tool, "args": args}))) }, calls)
    }
}

impl Relay for FakeRelay {
    fn call(&self, tool: &str, args: Value, _timeout: Duration) -> Result<Value, ToolError> {
        self.calls.lock().unwrap().push((tool.to_string(), args.clone()));
        (self.answer)(tool, &args)
    }
}

/// Collects every status the listener reports.
pub fn status_log() -> (Arc<Mutex<Vec<Status>>>, impl Fn(Status) + Send + Sync + 'static) {
    let log = Arc::new(Mutex::new(Vec::new()));
    let l = log.clone();
    (log, move |s| l.lock().unwrap().push(s))
}

pub fn read_token(dir: &Path) -> String {
    std::fs::read_to_string(dir.join(mcpbridge::TOKEN_FILE)).unwrap().trim().to_string()
}

/// A raw channel connection that speaks frames directly, with a reader thread so no read blocks a test forever.
pub struct Raw {
    pub stream: mcpbridge::Stream,
    lines: mpsc::Receiver<Option<String>>,
}

impl Raw {
    pub fn connect(ep: &Endpoint) -> std::io::Result<Raw> {
        let stream = mcpbridge::connect(ep)?;
        let read_half = stream.try_clone()?;
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            let mut r = BufReader::new(read_half);
            loop {
                let mut line = String::new();
                match r.read_line(&mut line) {
                    Ok(0) | Err(_) => {
                        let _ = tx.send(None);
                        return;
                    }
                    Ok(_) => {
                        if tx.send(Some(line)).is_err() {
                            return;
                        }
                    }
                }
            }
        });
        Ok(Raw { stream, lines: rx })
    }
    pub fn send_line(&mut self, line: &str) -> std::io::Result<()> {
        self.stream.write_all(line.as_bytes())?;
        self.stream.write_all(b"\n")?;
        self.stream.flush()
    }
    pub fn send(&mut self, v: &Value) -> std::io::Result<()> {
        self.send_line(&v.to_string())
    }
    /// The next frame, or `None` at end of stream. Panics after 5 s.
    pub fn recv(&self) -> Option<Value> {
        self.lines.recv_timeout(Duration::from_secs(5)).expect("no frame within 5 s").map(|l| serde_json::from_str(l.trim_end()).expect("frame is JSON"))
    }
    /// Sends a correct `hello` for `token` and returns the reply.
    pub fn hello(&mut self, token: &str) -> (String, Option<Value>) {
        let nonce = mcpbridge::new_nonce();
        let proof = mcpbridge::client_proof(token, &nonce);
        self.send(&json!({"type": "hello", "protocol": 1, "nonce": nonce, "proof": proof})).unwrap();
        (nonce, self.recv())
    }
}

impl Drop for Raw {
    /// Leaving closes the connection (the reader thread holds a clone of the stream).
    fn drop(&mut self) {
        self.stream.shutdown();
    }
}

/// Asserts a `welcome` whose proof matches `token` and `nonce`.
pub fn assert_welcome(reply: &Option<Value>, token: &str, nonce: &str) {
    let r = reply.as_ref().expect("a reply");
    assert_eq!(r["type"], "welcome", "{r}");
    assert_eq!(r["protocol"], 1);
    assert_eq!(r["proof"], json!(mcpbridge::app_proof(token, nonce)));
}

pub fn code_of(e: &Result<Value, ToolError>) -> Option<Code> {
    e.as_ref().err().map(|e| e.code)
}
