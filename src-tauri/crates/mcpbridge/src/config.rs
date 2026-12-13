//! `assistant_client_config` (CONTRACTS.md 11.7): how an assistant starts this executable.

use std::path::Path;

use serde::Serialize;
use serde_json::json;

use crate::{ErrorCode, ToolError};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ClientConfig {
    pub command: String,
    pub args: Vec<String>,
}

/// Removes a Windows verbatim prefix: `\\?\UNC\server\share` becomes `\\server\share`, any other
/// leading `\\?\` is dropped. Plain string handling; on other systems the path is kept as it is.
fn plain(path: String) -> String {
    if !cfg!(windows) {
        return path;
    }
    if let Some(rest) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = path.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        path
    }
}

/// `{command: <exe without a verbatim prefix>, args: ["--mcp"]}`.
pub fn client_config(exe: &Path) -> ClientConfig {
    ClientConfig { command: plain(exe.to_string_lossy().into_owned()), args: vec!["--mcp".to_string()] }
}

impl ClientConfig {
    /// The Claude Desktop configuration: `{"mcpServers": {"page-one": {"command": …, "args": ["--mcp"]}}}`.
    pub fn claude_desktop_json(&self) -> String {
        json!({"mcpServers": {"page-one": {"command": self.command, "args": self.args}}}).to_string()
    }
    /// The Claude Code line: `claude mcp add page-one -- "<path>" --mcp`.
    pub fn claude_code_line(&self) -> String {
        format!("claude mcp add page-one -- \"{}\" --mcp", self.command)
    }
}

/// The configuration for the running executable, canonicalised.
pub fn current_client_config() -> Result<ClientConfig, ToolError> {
    let exe = std::env::current_exe()
        .and_then(|p| p.canonicalize())
        .map_err(|e| ToolError::new(ErrorCode::Internal, format!("the app's own path is unknown: {e}")))?;
    Ok(client_config(&exe))
}
