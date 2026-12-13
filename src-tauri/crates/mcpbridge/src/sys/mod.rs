//! The operating system's half of the channel: a Unix domain socket or a named pipe. Both give a
//! `Stream` (read, write, clone, shut down from another thread) and a `ServerSocket` (bind, accept).

#[cfg(unix)]
mod unix;
#[cfg(unix)]
pub(crate) use unix::{std_handles_ok, ServerSocket};
#[cfg(unix)]
pub use unix::{connect, Stream};

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub(crate) use windows::{std_handles_ok, ServerSocket};
#[cfg(windows)]
pub use windows::{connect, Stream};

use std::time::Duration;

/// How long one write may wait for the other end to read before the connection is given up.
pub(crate) const WRITE_TIMEOUT: Duration = Duration::from_secs(2);
/// How often a waiting accept looks at the stop flag.
pub(crate) const POLL: Duration = Duration::from_millis(10);
