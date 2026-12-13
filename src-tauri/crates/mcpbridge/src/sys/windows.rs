//! Windows: the named pipe `\\.\pipe\page-one-mcp-<16 hex>`, created first-instance, rejecting remote
//! clients, with a DACL that has one entry: full access for the current user's SID. Every handle is
//! overlapped, so a blocked read or write can be cancelled from another thread.

use std::ffi::c_void;
use std::io::{self, Read, Write};
use std::mem::{size_of, zeroed};
use std::os::windows::io::AsRawHandle;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ACCESS_DENIED, ERROR_BROKEN_PIPE, ERROR_IO_PENDING, ERROR_NO_DATA, ERROR_OPERATION_ABORTED, ERROR_PIPE_BUSY, ERROR_PIPE_CONNECTED, ERROR_PIPE_NOT_CONNECTED,
    GENERIC_ALL, GENERIC_READ, GENERIC_WRITE, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
};
use windows_sys::Win32::Security::{
    AddAccessAllowedAce, GetLengthSid, GetTokenInformation, InitializeAcl, InitializeSecurityDescriptor, SetSecurityDescriptorDacl, TokenUser, ACCESS_ALLOWED_ACE, ACL, ACL_REVISION, SECURITY_ATTRIBUTES,
    SECURITY_DESCRIPTOR, TOKEN_QUERY, TOKEN_USER,
};
use windows_sys::Win32::Storage::FileSystem::{
    CreateFileW, GetFileType, ReadFile, WriteFile, FILE_FLAG_FIRST_PIPE_INSTANCE, FILE_FLAG_OVERLAPPED, FILE_TYPE_DISK, FILE_TYPE_PIPE, OPEN_EXISTING, PIPE_ACCESS_DUPLEX, SECURITY_IDENTIFICATION,
    SECURITY_SQOS_PRESENT,
};
use windows_sys::Win32::System::Pipes::{ConnectNamedPipe, CreateNamedPipeW, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES, PIPE_WAIT};
use windows_sys::Win32::System::Threading::{CreateEventW, GetCurrentProcess, OpenProcessToken, WaitForSingleObject};
use windows_sys::Win32::System::IO::{CancelIoEx, GetOverlappedResult, OVERLAPPED};

use super::{POLL, WRITE_TIMEOUT};
use crate::{Endpoint, ErrorCode, ToolError};

/// `SECURITY_DESCRIPTOR_REVISION` (its windows-sys home, `System_SystemServices`, is not a listed feature).
const SECURITY_DESCRIPTOR_REVISION: u32 = 1;
const PIPE_BUFFER: u32 = 65536;
/// How long a client waits for a free pipe instance.
const BUSY_WAIT: Duration = Duration::from_millis(1000);
/// How long a wait on an overlapped operation sleeps before looking at the closed flag.
const WAIT_SLICE_MS: u32 = 50;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}

fn last_error() -> u32 {
    unsafe { GetLastError() }
}

/// An owned handle, closed on drop.
struct Owned(HANDLE);
// SAFETY: a kernel handle may be used and closed from any thread.
unsafe impl Send for Owned {}
unsafe impl Sync for Owned {}
impl Drop for Owned {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

fn event() -> io::Result<Owned> {
    let h = unsafe { CreateEventW(null(), 1, 0, null()) };
    if h.is_null() {
        Err(io::Error::last_os_error())
    } else {
        Ok(Owned(h))
    }
}

/// One end of a pipe connection, used by the server and the client alike.
struct PipeConn {
    h: Owned,
    closed: AtomicBool,
    read_ev: Owned,
    write_ev: Owned,
}

impl PipeConn {
    fn new(h: HANDLE) -> io::Result<PipeConn> {
        let h = Owned(h);
        Ok(PipeConn { h, closed: AtomicBool::new(false), read_ev: event()?, write_ev: event()? })
    }

    /// Waits for an overlapped operation; cancels it when the connection is shut down or `deadline`
    /// passes. Returns the bytes transferred or the operation's error.
    fn finish(&self, ov: &OVERLAPPED, ev: &Owned, deadline: Option<Instant>) -> Result<u32, u32> {
        let mut timed_out = false;
        loop {
            if unsafe { WaitForSingleObject(ev.0, WAIT_SLICE_MS) } == WAIT_OBJECT_0 {
                break;
            }
            let late = deadline.is_some_and(|d| Instant::now() >= d);
            if self.closed.load(Ordering::SeqCst) || late {
                timed_out = late;
                unsafe { CancelIoEx(self.h.0, ov) };
                break;
            }
        }
        let mut n = 0u32;
        // bWait = TRUE: after a cancel this waits for the operation to end, so `ov` is never left in use.
        if unsafe { GetOverlappedResult(self.h.0, ov, &mut n, 1) } == 0 {
            let e = last_error();
            return Err(if timed_out && e == ERROR_OPERATION_ABORTED { u32::MAX } else { e });
        }
        Ok(n)
    }

    fn read(&self, buf: &mut [u8]) -> io::Result<usize> {
        if self.closed.load(Ordering::SeqCst) || buf.is_empty() {
            return Ok(0);
        }
        let len = buf.len().min(u32::MAX as usize) as u32;
        let mut ov: OVERLAPPED = unsafe { zeroed() };
        ov.hEvent = self.read_ev.0;
        if unsafe { ReadFile(self.h.0, buf.as_mut_ptr(), len, null_mut(), &mut ov) } == 0 {
            let e = last_error();
            if e != ERROR_IO_PENDING {
                return end_or_error(e);
            }
        }
        match self.finish(&ov, &self.read_ev, None) {
            Ok(n) => Ok(n as usize),
            Err(e) => end_or_error(e),
        }
    }

    fn write_all(&self, mut data: &[u8]) -> io::Result<()> {
        let deadline = Instant::now() + WRITE_TIMEOUT;
        while !data.is_empty() {
            if self.closed.load(Ordering::SeqCst) {
                return Err(io::Error::from(io::ErrorKind::BrokenPipe));
            }
            let len = data.len().min(1 << 20) as u32;
            let mut ov: OVERLAPPED = unsafe { zeroed() };
            ov.hEvent = self.write_ev.0;
            if unsafe { WriteFile(self.h.0, data.as_ptr(), len, null_mut(), &mut ov) } == 0 {
                let e = last_error();
                if e != ERROR_IO_PENDING {
                    return Err(write_error(e));
                }
            }
            match self.finish(&ov, &self.write_ev, Some(deadline)) {
                Ok(0) => return Err(io::Error::from(io::ErrorKind::WriteZero)),
                Ok(n) => data = &data[n as usize..],
                Err(u32::MAX) => return Err(io::Error::from(io::ErrorKind::TimedOut)),
                Err(e) => return Err(write_error(e)),
            }
        }
        Ok(())
    }

    fn shutdown(&self) {
        self.closed.store(true, Ordering::SeqCst);
        unsafe { CancelIoEx(self.h.0, null()) };
    }
}

fn end_or_error(e: u32) -> io::Result<usize> {
    match e {
        ERROR_BROKEN_PIPE | ERROR_PIPE_NOT_CONNECTED | ERROR_NO_DATA | ERROR_OPERATION_ABORTED => Ok(0),
        e => Err(io::Error::from_raw_os_error(e as i32)),
    }
}

fn write_error(e: u32) -> io::Error {
    match e {
        ERROR_BROKEN_PIPE | ERROR_PIPE_NOT_CONNECTED | ERROR_NO_DATA | ERROR_OPERATION_ABORTED => io::Error::from(io::ErrorKind::BrokenPipe),
        e => io::Error::from_raw_os_error(e as i32),
    }
}

/// One end of a channel connection.
pub struct Stream(Arc<PipeConn>);

impl Stream {
    pub fn try_clone(&self) -> io::Result<Stream> {
        Ok(Stream(self.0.clone()))
    }
    /// Ends the connection; a read blocked in another thread returns.
    pub fn shutdown(&self) {
        self.0.shutdown();
    }
}

impl Read for Stream {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.read(buf)
    }
}

impl Write for Stream {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.write_all(buf).map(|()| buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// Connects to the pipe as a client. Identification-level impersonation only, so a squatting server
/// cannot act as this user. A pipe whose instances are all busy is retried for up to a second.
pub fn connect(endpoint: &Endpoint) -> io::Result<Stream> {
    let Endpoint::Pipe(name) = endpoint else {
        return Err(io::Error::new(io::ErrorKind::Unsupported, "Unix sockets are not used on Windows"));
    };
    let w = wide(name);
    let deadline = Instant::now() + BUSY_WAIT;
    loop {
        let h = unsafe { CreateFileW(w.as_ptr(), GENERIC_READ | GENERIC_WRITE, 0, null(), OPEN_EXISTING, FILE_FLAG_OVERLAPPED | SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION, null_mut()) };
        if h != INVALID_HANDLE_VALUE {
            return PipeConn::new(h).map(|c| Stream(Arc::new(c)));
        }
        let e = last_error();
        if e == ERROR_PIPE_BUSY && Instant::now() < deadline {
            std::thread::sleep(super::POLL);
            continue;
        }
        return Err(io::Error::from_raw_os_error(e as i32));
    }
}

/// A security descriptor whose DACL has one entry: full access for the current user's SID.
struct UserOnly {
    _acl: Vec<u64>,
    _sd: Box<SECURITY_DESCRIPTOR>,
    sa: SECURITY_ATTRIBUTES,
}
// SAFETY: the descriptor and ACL are owned here, never changed after construction, and only read by the system.
unsafe impl Send for UserOnly {}

fn user_only() -> io::Result<Box<UserOnly>> {
    unsafe {
        let mut token: HANDLE = null_mut();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
            return Err(io::Error::last_os_error());
        }
        let token = Owned(token);
        let mut len = 0u32;
        GetTokenInformation(token.0, TokenUser, null_mut(), 0, &mut len);
        let mut info = vec![0u64; (len as usize).div_ceil(8).max(1)];
        if GetTokenInformation(token.0, TokenUser, info.as_mut_ptr() as *mut c_void, len, &mut len) == 0 {
            return Err(io::Error::last_os_error());
        }
        let sid = (*(info.as_ptr() as *const TOKEN_USER)).User.Sid;
        let acl_len = size_of::<ACL>() + size_of::<ACCESS_ALLOWED_ACE>() - size_of::<u32>() + GetLengthSid(sid) as usize;
        let mut acl = vec![0u64; acl_len.div_ceil(8)];
        let acl_ptr = acl.as_mut_ptr() as *mut ACL;
        if InitializeAcl(acl_ptr, acl_len as u32, ACL_REVISION) == 0 || AddAccessAllowedAce(acl_ptr, ACL_REVISION, GENERIC_ALL, sid) == 0 {
            return Err(io::Error::last_os_error());
        }
        let mut sd: Box<SECURITY_DESCRIPTOR> = Box::new(zeroed());
        let sd_ptr = &mut *sd as *mut SECURITY_DESCRIPTOR as *mut c_void;
        if InitializeSecurityDescriptor(sd_ptr, SECURITY_DESCRIPTOR_REVISION) == 0 || SetSecurityDescriptorDacl(sd_ptr, 1, acl_ptr, 0) == 0 {
            return Err(io::Error::last_os_error());
        }
        let sa = SECURITY_ATTRIBUTES { nLength: size_of::<SECURITY_ATTRIBUTES>() as u32, lpSecurityDescriptor: sd_ptr, bInheritHandle: 0 };
        Ok(Box::new(UserOnly { _acl: acl, _sd: sd, sa }))
    }
}

pub(crate) struct ServerSocket {
    name: Vec<u16>,
    security: Box<UserOnly>,
    /// The instance waiting for the next client.
    pending: Option<Owned>,
}

impl ServerSocket {
    fn instance(&self, first: bool) -> io::Result<Owned> {
        let mut open_mode = PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED;
        if first {
            open_mode |= FILE_FLAG_FIRST_PIPE_INSTANCE;
        }
        let pipe_mode = PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS;
        let h = unsafe { CreateNamedPipeW(self.name.as_ptr(), open_mode, pipe_mode, PIPE_UNLIMITED_INSTANCES, PIPE_BUFFER, PIPE_BUFFER, 0, &self.security.sa) };
        if h == INVALID_HANDLE_VALUE {
            Err(io::Error::last_os_error())
        } else {
            Ok(Owned(h))
        }
    }

    /// Creates the first instance. If the name already exists (another Page One, or a squatter),
    /// creation fails with access denied or pipe busy: `in_use`.
    pub(crate) fn bind(endpoint: &Endpoint) -> Result<ServerSocket, ToolError> {
        let Endpoint::Pipe(name) = endpoint else {
            return Err(ToolError::new(ErrorCode::Internal, "Unix sockets are not used on Windows"));
        };
        let security = user_only().map_err(|e| ToolError::new(ErrorCode::Internal, format!("Could not build the pipe's access list: {e}")))?;
        let mut s = ServerSocket { name: wide(name), security, pending: None };
        match s.instance(true) {
            Ok(h) => s.pending = Some(h),
            Err(e) if matches!(e.raw_os_error().map(|c| c as u32), Some(ERROR_ACCESS_DENIED | ERROR_PIPE_BUSY)) => {
                return Err(ToolError::new(ErrorCode::InUse, "Another Page One is already listening for AI assistants."));
            }
            Err(e) => return Err(ToolError::new(ErrorCode::Internal, format!("Could not listen: {e}"))),
        }
        Ok(s)
    }

    /// The next connection, or `None` once `stop` is set.
    pub(crate) fn accept(&mut self, stop: &AtomicBool) -> Option<Stream> {
        loop {
            if stop.load(Ordering::SeqCst) {
                return None;
            }
            let h = match self.pending.take() {
                Some(h) => h,
                None => match self.instance(false) {
                    Ok(h) => h,
                    Err(_) => {
                        std::thread::sleep(POLL);
                        continue;
                    }
                },
            };
            let Ok(ev) = event() else {
                self.pending = Some(h);
                std::thread::sleep(POLL);
                continue;
            };
            let mut ov: OVERLAPPED = unsafe { zeroed() };
            ov.hEvent = ev.0;
            let connected = if unsafe { ConnectNamedPipe(h.0, &mut ov) } != 0 {
                true
            } else {
                match last_error() {
                    ERROR_PIPE_CONNECTED => true,
                    ERROR_IO_PENDING => loop {
                        if unsafe { WaitForSingleObject(ev.0, POLL.as_millis() as u32) } == WAIT_OBJECT_0 {
                            let mut n = 0u32;
                            break unsafe { GetOverlappedResult(h.0, &ov, &mut n, 0) } != 0;
                        }
                        if stop.load(Ordering::SeqCst) {
                            let mut n = 0u32;
                            unsafe {
                                CancelIoEx(h.0, &ov);
                                GetOverlappedResult(h.0, &ov, &mut n, 1);
                            }
                            return None; // `h` closes here: no instance is left
                        }
                    },
                    _ => false,
                }
            };
            if connected {
                let raw = h.0;
                std::mem::forget(h);
                match PipeConn::new(raw) {
                    Ok(c) => return Some(Stream(Arc::new(c))),
                    Err(_) => continue,
                }
            }
            // A client that came and went before the connect finished: use a fresh instance.
        }
    }

    /// Closes the waiting instance; the name disappears with the last open handle.
    pub(crate) fn remove(mut self) {
        self.pending = None;
    }
}

/// The standard input and output must be pipes or files. A null handle (started from Explorer) or a
/// console (a bare console) means no assistant started us: exit quietly.
pub(crate) fn std_handles_ok() -> bool {
    let ok = |h: HANDLE| !h.is_null() && h != INVALID_HANDLE_VALUE && matches!(unsafe { GetFileType(h) }, FILE_TYPE_PIPE | FILE_TYPE_DISK);
    ok(io::stdin().as_raw_handle() as HANDLE) && ok(io::stdout().as_raw_handle() as HANDLE)
}
