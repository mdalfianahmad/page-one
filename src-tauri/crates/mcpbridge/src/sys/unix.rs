//! macOS and Linux: the Unix domain socket `<settings>/mcp/sock` in a 0700 folder, mode 0600.

use std::io::{self, Read, Write};
use std::os::unix::fs::{DirBuilderExt, FileTypeExt, PermissionsExt};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use super::{POLL, WRITE_TIMEOUT};
use crate::{Endpoint, ErrorCode, ToolError};

/// One end of a channel connection.
pub struct Stream(UnixStream);

impl Stream {
    pub fn try_clone(&self) -> io::Result<Stream> {
        self.0.try_clone().map(Stream)
    }
    /// Ends the connection in both directions; a read blocked in another thread returns.
    pub fn shutdown(&self) {
        let _ = self.0.shutdown(std::net::Shutdown::Both);
    }
}

impl Read for Stream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.read(buf)
    }
}

impl Write for Stream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.0.flush()
    }
}

/// Connects to the endpoint as a client.
pub fn connect(endpoint: &Endpoint) -> io::Result<Stream> {
    match endpoint {
        Endpoint::Unix(p) => UnixStream::connect(p).map(Stream),
        Endpoint::Pipe(_) => Err(io::Error::new(io::ErrorKind::Unsupported, "named pipes exist only on Windows")),
    }
}

pub(crate) struct ServerSocket {
    listener: UnixListener,
    path: PathBuf,
}

fn internal(what: &str, e: io::Error) -> ToolError {
    ToolError::new(ErrorCode::Internal, format!("{what}: {e}"))
}

/// Creates `dir` with mode 0700, or tightens an existing folder to 0700. A symlink is refused.
fn private_folder(dir: &Path) -> Result<(), ToolError> {
    match std::fs::symlink_metadata(dir) {
        Ok(m) if m.is_dir() => {}
        Ok(_) => return Err(ToolError::new(ErrorCode::Internal, "The mcp folder is not a folder.")),
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            if let Some(parent) = dir.parent() {
                std::fs::create_dir_all(parent).map_err(|e| internal("Could not create the settings folder", e))?;
            }
            std::fs::DirBuilder::new().mode(0o700).create(dir).map_err(|e| internal("Could not create the mcp folder", e))?;
        }
        Err(e) => return Err(internal("Could not read the mcp folder", e)),
    }
    std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700)).map_err(|e| internal("Could not restrict the mcp folder", e))
}

impl ServerSocket {
    /// Binds the socket: the folder is made 0700 first; a socket file nobody answers on (left by a
    /// crash) is removed; one somebody answers on means another Page One is listening (`in_use`).
    pub(crate) fn bind(endpoint: &Endpoint) -> Result<ServerSocket, ToolError> {
        let Endpoint::Unix(path) = endpoint else {
            return Err(ToolError::new(ErrorCode::Internal, "named pipes exist only on Windows"));
        };
        let dir = path.parent().ok_or_else(|| ToolError::new(ErrorCode::Internal, "The socket path has no folder."))?;
        private_folder(dir)?;
        if let Ok(m) = std::fs::symlink_metadata(path) {
            if !m.file_type().is_socket() {
                return Err(ToolError::new(ErrorCode::InUse, "Something that is not a socket is in the way of the assistant socket."));
            }
            if UnixStream::connect(path).is_ok() {
                return Err(ToolError::new(ErrorCode::InUse, "Another Page One is already listening for AI assistants."));
            }
            std::fs::remove_file(path).map_err(|e| internal("Could not remove the old socket", e))?;
        }
        let listener = UnixListener::bind(path).map_err(|e| {
            if e.kind() == io::ErrorKind::AddrInUse {
                ToolError::new(ErrorCode::InUse, "Another Page One is already listening for AI assistants.")
            } else {
                internal("Could not listen", e)
            }
        })?;
        let socket = ServerSocket { listener, path: path.clone() };
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600)).map_err(|e| internal("Could not restrict the socket", e))?;
        socket.listener.set_nonblocking(true).map_err(|e| internal("Could not listen", e))?;
        Ok(socket)
    }

    /// The next connection, or `None` once `stop` is set.
    pub(crate) fn accept(&mut self, stop: &AtomicBool) -> Option<Stream> {
        loop {
            if stop.load(Ordering::SeqCst) {
                return None;
            }
            match self.listener.accept() {
                Ok((s, _)) => {
                    // An accepted socket inherits non-blocking mode on macOS.
                    if s.set_nonblocking(false).is_ok() && s.set_write_timeout(Some(WRITE_TIMEOUT)).is_ok() {
                        return Some(Stream(s));
                    }
                }
                Err(_) => std::thread::sleep(POLL),
            }
        }
    }

    /// Removes the socket file.
    pub(crate) fn remove(self) {
        drop(self.listener);
        let _ = std::fs::remove_file(&self.path);
    }
}

/// macOS and Linux: the standard handles need no check; a closed one fails its first read or write.
pub(crate) fn std_handles_ok() -> bool {
    true
}
