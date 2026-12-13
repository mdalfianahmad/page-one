//! AI assistants (MCP), native half (PRD "AI assistants (MCP)", CONTRACTS.md section 11).
//!
//! `page-one --mcp` runs `run_main`: an MCP server on standard input and output (`stdio`) that answers
//! `initialize` and `tools/list` itself, validates each `tools/call` (`tools`), and relays it over the
//! local channel to the running app. The running app's side of that channel is `Listener`. No Tauri
//! dependency: the app shell (`src-tauri/src/assistant.rs`) only adapts this crate.

pub mod limits;
mod client;
mod config;
mod endpoint;
mod proto;
mod server;
mod stdio;
mod sys;
mod tools;

pub use client::{run_main, ChannelClient, APP_UNAVAILABLE};
pub use endpoint::{current_platform, endpoint, user_endpoint, Endpoint, TOKEN_FILE};
pub use proto::{app_proof, client_proof, new_nonce};
pub use server::{stop_before_restart, Listener, ListenerOptions, Relay, Status};
pub use sys::{connect, Stream};
pub use config::{client_config, current_client_config, ClientConfig};
pub use stdio::{call_result, run_stdio, INSTRUCTIONS};
pub use tools::{tools_list, validate, TOOL_NAMES};

pub const SUPPORTED_PROTOCOL_VERSIONS: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    AppUnavailable,
    AuthFailed,
    Busy,
    InUse,
    PathTooLong,
    Protocol,
    TooLarge,
    InvalidInput,
    UnknownTool,
    NoScript,
    ReadOnly,
    NotFound,
    StaleBase,
    LimitReached,
    Timeout,
    Disabled,
    Internal,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct ToolError {
    pub code: ErrorCode,
    pub message: String,
}

pub trait Connector {
    fn call(&mut self, tool: &str, args: &serde_json::Value) -> Result<serde_json::Value, ToolError>;
}

impl ErrorCode {
    /// The wire name (`snake_case`).
    pub fn as_str(self) -> &'static str {
        match self {
            ErrorCode::AppUnavailable => "app_unavailable",
            ErrorCode::AuthFailed => "auth_failed",
            ErrorCode::Busy => "busy",
            ErrorCode::InUse => "in_use",
            ErrorCode::PathTooLong => "path_too_long",
            ErrorCode::Protocol => "protocol",
            ErrorCode::TooLarge => "too_large",
            ErrorCode::InvalidInput => "invalid_input",
            ErrorCode::UnknownTool => "unknown_tool",
            ErrorCode::NoScript => "no_script",
            ErrorCode::ReadOnly => "read_only",
            ErrorCode::NotFound => "not_found",
            ErrorCode::StaleBase => "stale_base",
            ErrorCode::LimitReached => "limit_reached",
            ErrorCode::Timeout => "timeout",
            ErrorCode::Disabled => "disabled",
            ErrorCode::Internal => "internal",
        }
    }
    /// The code for a wire name; an unknown name is `internal`.
    pub fn parse(s: &str) -> ErrorCode {
        serde_json::from_value(serde_json::Value::String(s.to_string())).unwrap_or(ErrorCode::Internal)
    }
}

impl ToolError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }
}

impl std::fmt::Display for ToolError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code.as_str(), self.message)
    }
}

impl std::error::Error for ToolError {}

/// True when any argument after the program is exactly `--mcp`.
pub fn is_mcp_invocation(argv: &[String]) -> bool {
    argv.iter().skip(1).any(|a| a == "--mcp")
}
