//! The channel protocol, version 1 (CONTRACTS.md 11.4): frames, proofs, and messages.

use std::io::{self, BufRead};

use serde_json::{json, Value};

use crate::ToolError;

pub(crate) const PROTOCOL: u64 = 1;

/// `sha256_hex("page-one-mcp/1 client " + token + " " + nonce)`.
pub fn client_proof(token: &str, nonce: &str) -> String {
    fileio::sha256_hex(format!("page-one-mcp/1 client {token} {nonce}").as_bytes())
}

/// `sha256_hex("page-one-mcp/1 app " + token + " " + nonce)`.
pub fn app_proof(token: &str, nonce: &str) -> String {
    fileio::sha256_hex(format!("page-one-mcp/1 app {token} {nonce}").as_bytes())
}

/// A fresh nonce: 32 random bytes as 64 hex characters (empty if the system has no random source).
pub fn new_nonce() -> String {
    crate::endpoint::random_hex32().unwrap_or_default()
}

/// Compares two proofs without stopping at the first difference.
pub(crate) fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

pub(crate) enum Frame {
    Line(Vec<u8>),
    /// Over the limit: nothing more is read from this connection.
    TooLarge,
    Eof,
}

/// Reads one frame (a line without its `\n`). As soon as a line passes `max` bytes it is reported as
/// `TooLarge`, before the rest of it is read or any of it is parsed.
pub(crate) fn read_frame(r: &mut impl BufRead, max: usize) -> io::Result<Frame> {
    let mut acc: Vec<u8> = Vec::new();
    loop {
        let buf = match r.fill_buf() {
            Ok(b) => b,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(e),
        };
        if buf.is_empty() {
            return Ok(Frame::Eof); // a frame without its newline is incomplete
        }
        let (chunk, used, done) = match buf.iter().position(|&b| b == b'\n') {
            Some(i) => (&buf[..i], i + 1, true),
            None => (buf, buf.len(), false),
        };
        if acc.len() + chunk.len() > max {
            return Ok(Frame::TooLarge);
        }
        acc.extend_from_slice(chunk);
        r.consume(used);
        if done {
            return Ok(Frame::Line(acc));
        }
    }
}

/// One frame on the wire: the JSON text and a newline (serde_json never writes a raw newline).
pub(crate) fn line(v: &Value) -> Vec<u8> {
    let mut s = serde_json::to_vec(v).unwrap_or_default();
    s.push(b'\n');
    s
}

pub(crate) fn hello(nonce: &str, proof: &str) -> Value {
    json!({"type": "hello", "protocol": PROTOCOL, "nonce": nonce, "proof": proof})
}

pub(crate) fn welcome(proof: &str) -> Value {
    json!({"type": "welcome", "protocol": PROTOCOL, "proof": proof})
}

pub(crate) fn refused(code: crate::ErrorCode, message: &str) -> Value {
    json!({"type": "refused", "code": code.as_str(), "message": message})
}

pub(crate) fn closing(code: crate::ErrorCode) -> Value {
    json!({"type": "closing", "code": code.as_str()})
}

pub(crate) fn result(id: u32, outcome: &Result<Value, ToolError>) -> Value {
    match outcome {
        Ok(v) => json!({"type": "result", "id": id, "ok": v}),
        Err(e) => json!({"type": "result", "id": id, "error": {"code": e.code.as_str(), "message": e.message}}),
    }
}
