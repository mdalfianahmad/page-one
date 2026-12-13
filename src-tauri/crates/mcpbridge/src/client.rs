//! The `--mcp` process's side of the channel: connects on the first `tools/call`, proves it knows the
//! token, checks the app's proof, and keeps one connection, reconnecting once when it is found broken.

use std::io::{BufReader, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::endpoint::{random_hex32, read_token};
use crate::limits::{CALL_TIMEOUT_MS, CONNECT_TIMEOUT_MS, MAX_FRAME_IN_BYTES, MAX_FRAME_OUT_BYTES};
use crate::proto::{self, Frame};
use crate::sys::{connect, Stream};
use crate::{Connector, Endpoint, ErrorCode, ToolError};

pub const APP_UNAVAILABLE: &str = "Page One is not running, or \"Allow AI assistants\" is off. Open Page One and turn it on in the AI assistant panel.";
const TOO_LARGE_CALL: &str = "The call is larger than the channel allows.";
/// How much longer than the app's own call timeout the client waits for an answer.
const ANSWER_GRACE: Duration = Duration::from_millis(2000);

fn unavailable() -> ToolError {
    ToolError::new(ErrorCode::AppUnavailable, APP_UNAVAILABLE)
}

struct Conn {
    stream: Stream,
    frames: Receiver<Frame>,
}

impl Drop for Conn {
    fn drop(&mut self) {
        self.stream.shutdown();
    }
}

/// The channel client: a `Connector` for `run_stdio`.
pub struct ChannelClient {
    endpoint: Option<Endpoint>,
    token_dir: PathBuf,
    connect_timeout: Duration,
    call_timeout: Duration,
    conn: Option<Conn>,
    next_id: u32,
}

enum Outcome {
    /// The call's outcome, and whether the connection can carry the next call.
    Done(Result<Value, ToolError>, bool),
    /// The connection was broken before this call was taken up: safe to send it again.
    Broken,
}

impl ChannelClient {
    pub fn new(endpoint: Endpoint, token_dir: &Path) -> Self {
        Self::with_timeouts(endpoint, token_dir, Duration::from_millis(CONNECT_TIMEOUT_MS), Duration::from_millis(CALL_TIMEOUT_MS))
    }

    pub fn with_timeouts(endpoint: Endpoint, token_dir: &Path, connect_timeout: Duration, call_timeout: Duration) -> Self {
        Self { endpoint: Some(endpoint), token_dir: token_dir.to_path_buf(), connect_timeout, call_timeout, conn: None, next_id: 0 }
    }

    /// A client with no endpoint (its folders could not be found): every call is `app_unavailable`.
    pub fn without_endpoint() -> Self {
        let mut c = Self::new(Endpoint::Pipe(String::new()), Path::new(""));
        c.endpoint = None;
        c
    }

    /// Connects and runs the handshake within the connect timeout.
    fn open(&self) -> Result<Conn, ToolError> {
        let endpoint = self.endpoint.as_ref().ok_or_else(unavailable)?;
        let token = read_token(&self.token_dir).ok_or_else(unavailable)?;
        let by = Instant::now() + self.connect_timeout;
        let stream = connect(endpoint).map_err(|_| unavailable())?;
        let read_half = stream.try_clone().map_err(|_| unavailable())?;
        let (tx, frames) = mpsc::channel();
        std::thread::spawn(move || {
            let mut r = BufReader::with_capacity(64 * 1024, read_half);
            loop {
                let f = proto::read_frame(&mut r, MAX_FRAME_OUT_BYTES).unwrap_or(Frame::Eof);
                let last = !matches!(f, Frame::Line(_));
                if tx.send(f).is_err() || last {
                    return;
                }
            }
        });
        let mut conn = Conn { stream, frames };
        let nonce = random_hex32()?;
        conn.stream.write_all(&proto::line(&proto::hello(&nonce, &proto::client_proof(&token, &nonce)))).map_err(|_| unavailable())?;
        let first = conn.frames.recv_timeout(by.saturating_duration_since(Instant::now()));
        let Ok(Frame::Line(line)) = first else {
            return Err(unavailable());
        };
        let reply: Value = serde_json::from_slice(&line).map_err(|_| unavailable())?;
        match reply["type"].as_str() {
            Some("welcome") if reply["protocol"] == json!(proto::PROTOCOL) && reply["proof"].as_str().is_some_and(|p| proto::same(p, &proto::app_proof(&token, &nonce))) => Ok(conn),
            Some("refused") if reply["code"] == "busy" => Err(ToolError::new(ErrorCode::Busy, "Page One already has the most assistants it allows connected.")),
            _ => Err(unavailable()), // a wrong proof: not Page One, or another token
        }
    }

    fn exchange(&mut self, tool: &str, args: &Value) -> Outcome {
        let Some(conn) = self.conn.as_mut() else {
            return Outcome::Broken;
        };
        // Anything that arrived while idle (a `closing`, the end of the stream) means it is broken.
        loop {
            match conn.frames.try_recv() {
                Ok(Frame::Line(_)) => continue,
                Ok(_) | Err(mpsc::TryRecvError::Disconnected) => return Outcome::Broken,
                Err(mpsc::TryRecvError::Empty) => break,
            }
        }
        self.next_id = self.next_id.wrapping_add(1);
        let id = self.next_id;
        let frame = proto::line(&json!({"type": "call", "id": id, "tool": tool, "args": args}));
        // The app refuses a frame over its limit; refuse it here first rather than send it.
        if frame.len() - 1 > MAX_FRAME_IN_BYTES {
            return Outcome::Done(Err(ToolError::new(ErrorCode::TooLarge, TOO_LARGE_CALL)), true);
        }
        if conn.stream.write_all(&frame).is_err() {
            // The app may have answered before closing (`closing` with `too_large`): read that first.
            if let Ok(Frame::Line(l)) = conn.frames.recv_timeout(self.connect_timeout) {
                if serde_json::from_slice::<Value>(&l).is_ok_and(|m| m["type"] == "closing" && m["code"] == "too_large") {
                    return Outcome::Done(Err(ToolError::new(ErrorCode::TooLarge, TOO_LARGE_CALL)), false);
                }
            }
            return Outcome::Broken;
        }
        let by = Instant::now() + self.call_timeout + ANSWER_GRACE;
        loop {
            let frame = match conn.frames.recv_timeout(by.saturating_duration_since(Instant::now())) {
                Ok(f) => f,
                Err(RecvTimeoutError::Timeout) => return Outcome::Done(Err(ToolError::new(ErrorCode::Timeout, "Page One did not answer in time.")), false),
                Err(RecvTimeoutError::Disconnected) => Frame::Eof,
            };
            let line = match frame {
                Frame::Line(l) => l,
                Frame::TooLarge => return Outcome::Done(Err(ToolError::new(ErrorCode::TooLarge, "The answer is larger than the channel allows.")), false),
                Frame::Eof => return Outcome::Broken,
            };
            let Ok(msg) = serde_json::from_slice::<Value>(&line) else {
                return Outcome::Done(Err(ToolError::new(ErrorCode::Protocol, "Page One sent something unexpected.")), false);
            };
            match msg["type"].as_str() {
                Some("result") if msg["id"] == json!(id) => {
                    if let Some(ok) = msg.get("ok") {
                        return Outcome::Done(Ok(ok.clone()), true);
                    }
                    let code = ErrorCode::parse(msg["error"]["code"].as_str().unwrap_or(""));
                    let message = msg["error"]["message"].as_str().unwrap_or("").to_string();
                    return Outcome::Done(Err(ToolError::new(code, message)), code != ErrorCode::Disabled);
                }
                Some("result") => continue, // an answer to an earlier call that timed out here
                // `too_large` answers this call's frame; any other `closing` arrived before the app took the
                // call up (an in-flight call gets its own `disabled` result first), so it can be sent again.
                Some("closing") if msg["code"] == "too_large" => return Outcome::Done(Err(ToolError::new(ErrorCode::TooLarge, TOO_LARGE_CALL)), false),
                Some("closing") => return Outcome::Broken,
                _ => return Outcome::Done(Err(ToolError::new(ErrorCode::Protocol, "Page One sent something unexpected.")), false),
            }
        }
    }
}

impl Connector for ChannelClient {
    /// Connects if not connected, and reconnects once on a broken connection before giving up with
    /// `app_unavailable`.
    fn call(&mut self, tool: &str, args: &Value) -> Result<Value, ToolError> {
        let mut reconnected = false;
        loop {
            if self.conn.is_none() {
                self.conn = Some(self.open()?);
                reconnected = true;
            }
            match self.exchange(tool, args) {
                Outcome::Done(r, keep) => {
                    if !keep {
                        self.conn = None; // its state is unknown or it is closing: start afresh next time
                    }
                    return r;
                }
                Outcome::Broken => {
                    self.conn = None;
                    if reconnected {
                        return Err(unavailable());
                    }
                }
            }
        }
    }
}

/// `page-one --mcp`: the MCP server on the real standard input and output, relaying to this user's
/// endpoint. Returns the exit code: 0 at end of input; non-zero, without a word, when the standard
/// handles are missing (started from Explorer or a bare console) or standard output fails.
pub fn run_main(app_version: &str) -> i32 {
    if !crate::sys::std_handles_ok() {
        return 3;
    }
    let mut conn = match crate::endpoint::user_endpoint() {
        Ok((endpoint, dir)) => ChannelClient::new(endpoint, &dir),
        Err(_) => ChannelClient::without_endpoint(),
    };
    let stdin = std::io::stdin();
    let stdout = std::io::stdout();
    crate::run_stdio(stdin.lock(), stdout.lock(), std::io::stderr(), &mut conn, app_version)
}
