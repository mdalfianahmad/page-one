//! Where the channel lives and the token both ends prove they know (CONTRACTS.md 11.3).

use std::io::Write;
use std::path::{Path, PathBuf};

use crate::{ErrorCode, ToolError};

/// The local channel: a Unix domain socket (macOS, Linux) or a named pipe (Windows).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Endpoint {
    Unix(PathBuf),
    Pipe(String),
}

/// The token file's name in the settings folder.
pub const TOKEN_FILE: &str = "mcp-token";
/// The longest socket path that fits `sockaddr_un` on macOS.
const MAX_SOCKET_PATH_BYTES: usize = 103;

/// The endpoint for `platform`: `<settings>/mcp/sock`, or `\\.\pipe\page-one-mcp-<first 16 hex of the
/// SHA-256 of the lower-cased %LOCALAPPDATA%>`.
pub fn endpoint(folders: &fileio::Folders, platform: fileio::Platform, env: impl Fn(&str) -> Option<String>) -> Result<Endpoint, ToolError> {
    match platform {
        fileio::Platform::Windows => {
            let local = env("LOCALAPPDATA").filter(|v| !v.trim().is_empty()).ok_or_else(|| ToolError::new(ErrorCode::Internal, "LOCALAPPDATA is not set"))?;
            let hex = fileio::sha256_hex(local.to_lowercase().as_bytes());
            Ok(Endpoint::Pipe(format!(r"\\.\pipe\page-one-mcp-{}", &hex[..16])))
        }
        fileio::Platform::MacOs | fileio::Platform::Linux => {
            let path = format!("{}/mcp/sock", folders.settings);
            if path.len() > MAX_SOCKET_PATH_BYTES {
                return Err(ToolError::new(ErrorCode::PathTooLong, format!("The socket path is {} bytes; the limit is {MAX_SOCKET_PATH_BYTES}.", path.len())));
            }
            Ok(Endpoint::Unix(PathBuf::from(path)))
        }
    }
}

/// The platform this build runs on.
pub fn current_platform() -> fileio::Platform {
    if cfg!(target_os = "macos") {
        fileio::Platform::MacOs
    } else if cfg!(windows) {
        fileio::Platform::Windows
    } else {
        fileio::Platform::Linux
    }
}

/// This user's endpoint and token folder (the settings folder), from the process environment.
pub fn user_endpoint() -> Result<(Endpoint, PathBuf), ToolError> {
    let env = |k: &str| std::env::var(k).ok();
    let folders = fileio::resolve_folders(current_platform(), env).map_err(|e| ToolError::new(ErrorCode::Internal, e.message))?;
    let ep = endpoint(&folders, current_platform(), env)?;
    Ok((ep, PathBuf::from(folders.settings)))
}

/// 32 bytes from the operating system's random source, as 64 lower-case hex characters.
pub(crate) fn random_hex32() -> Result<String, ToolError> {
    let mut bytes = [0u8; 32];
    getrandom::getrandom(&mut bytes).map_err(|e| ToolError::new(ErrorCode::Internal, format!("no random source: {e}")))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

pub(crate) fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Writes the token atomically (a temporary file, then a rename), mode 0600 on macOS and Linux.
pub(crate) fn write_token(dir: &Path, token: &str) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let tmp = dir.join(".mcp-token.tmp");
    let _ = std::fs::remove_file(&tmp);
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut opts, 0o600);
    let mut f = opts.open(&tmp)?;
    #[cfg(unix)]
    std::fs::set_permissions(&tmp, std::os::unix::fs::PermissionsExt::from_mode(0o600))?;
    f.write_all(token.as_bytes())?;
    f.sync_all()?;
    drop(f);
    std::fs::rename(&tmp, dir.join(TOKEN_FILE))
}

/// The token in `dir`, if there is a well-formed one.
pub(crate) fn read_token(dir: &Path) -> Option<String> {
    let t = std::fs::read_to_string(dir.join(TOKEN_FILE)).ok()?;
    let t = t.trim();
    is_hex64(t).then(|| t.to_string())
}

/// Removes the token file if it still holds `token`.
pub(crate) fn remove_token(dir: &Path, token: &str) {
    if read_token(dir).as_deref() == Some(token) {
        let _ = std::fs::remove_file(dir.join(TOKEN_FILE));
    }
}
