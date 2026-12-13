//! US-101-AC2 on Windows: the named pipe's access list, first-instance flag, and remote-client rejection,
//! read back from the operating system.
#![cfg(windows)]

mod common;

use std::ffi::c_void;
use std::ptr::{null, null_mut};

use common::*;
use mcpbridge::{Endpoint, ErrorCode, Listener};
use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, LocalFree, GENERIC_ALL, GENERIC_READ, GENERIC_WRITE, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::Security::Authorization::{GetSecurityInfo, SE_KERNEL_OBJECT};
use windows_sys::Win32::Security::{
    EqualSid, GetAce, GetTokenInformation, TokenUser, ACCESS_ALLOWED_ACE, ACE_HEADER, ACL, DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, TOKEN_QUERY, TOKEN_USER,
};
use windows_sys::Win32::Storage::FileSystem::{CreateFileW, FILE_ALL_ACCESS, FILE_FLAG_OVERLAPPED, OPEN_EXISTING, PIPE_ACCESS_DUPLEX, READ_CONTROL};
use windows_sys::Win32::System::Pipes::{CreateNamedPipeW, PIPE_READMODE_BYTE, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES, PIPE_WAIT};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

const ACCESS_ALLOWED_ACE_TYPE: u8 = 0;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}

fn open(name: &str, access: u32) -> Result<HANDLE, u32> {
    let w = wide(name);
    let h = unsafe { CreateFileW(w.as_ptr(), access, 0, null(), OPEN_EXISTING, 0, null_mut()) };
    if h == INVALID_HANDLE_VALUE {
        Err(unsafe { GetLastError() })
    } else {
        Ok(h)
    }
}

/// The current user's SID, as bytes, from the process token.
fn current_user_sid() -> Vec<u8> {
    unsafe {
        let mut token: HANDLE = null_mut();
        assert_ne!(OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token), 0);
        let mut len = 0u32;
        GetTokenInformation(token, TokenUser, null_mut(), 0, &mut len);
        let mut buf = vec![0u64; (len as usize).div_ceil(8)];
        assert_ne!(GetTokenInformation(token, TokenUser, buf.as_mut_ptr() as *mut c_void, len, &mut len), 0);
        CloseHandle(token);
        let user = &*(buf.as_ptr() as *const TOKEN_USER);
        let sid = user.User.Sid as *const u8;
        let sid_len = 8 + 4 * (*sid.add(1) as usize);
        std::slice::from_raw_parts(sid, sid_len).to_vec()
    }
}

// @covers US-101-AC2
#[test]
fn us_101_ac2_the_pipe_access_list_has_one_entry_granting_only_the_current_user() {
    let dir = temp_dir("dacl");
    let ep = test_endpoint(&dir);
    let Endpoint::Pipe(name) = &ep else { panic!("a pipe on Windows") };
    assert!(name.starts_with(r"\\.\pipe\page-one-mcp-") && name.len() == r"\\.\pipe\page-one-mcp-".len() + 16);
    let (relay, _) = FakeRelay::echo();
    let (_, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();

    let h = open(name, GENERIC_READ | GENERIC_WRITE | READ_CONTROL).expect("the current user opens the pipe");
    unsafe {
        let mut dacl: *mut ACL = null_mut();
        let mut sd: PSECURITY_DESCRIPTOR = null_mut();
        let rc = GetSecurityInfo(h, SE_KERNEL_OBJECT, DACL_SECURITY_INFORMATION, null_mut(), null_mut(), &mut dacl, null_mut(), &mut sd);
        assert_eq!(rc, 0, "GetSecurityInfo");
        assert!(!dacl.is_null(), "the pipe has a DACL (a null DACL would grant everyone)");
        assert_eq!((*dacl).AceCount, 1, "exactly one entry");
        let mut ace: *mut c_void = null_mut();
        assert_ne!(GetAce(dacl, 0, &mut ace), 0);
        let header = &*(ace as *const ACE_HEADER);
        assert_eq!(header.AceType, ACCESS_ALLOWED_ACE_TYPE, "an allow entry");
        let allowed = &*(ace as *const ACCESS_ALLOWED_ACE);
        assert!(allowed.Mask == GENERIC_ALL || allowed.Mask & FILE_ALL_ACCESS == FILE_ALL_ACCESS, "full access, mask {:#x}", allowed.Mask);
        let mut me = current_user_sid();
        let sid = &allowed.SidStart as *const u32 as *mut c_void;
        assert_ne!(EqualSid(sid, me.as_mut_ptr() as *mut c_void), 0, "the entry names the current user's SID");
        LocalFree(sd);
        CloseHandle(h);
    }
    l.stop();
}

// @covers US-101-AC2
#[test]
fn us_101_ac2_the_pipe_is_created_first_instance_so_a_second_server_is_refused() {
    let dir = temp_dir("first");
    let ep = test_endpoint(&dir);
    let (relay, _) = FakeRelay::echo();
    let (_, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let (relay2, _) = FakeRelay::echo();
    let (_, sink2) = status_log();
    let other = temp_dir("first2");
    match Listener::start(&ep, &other, relay2, sink2) {
        Err(e) => assert_eq!(e.code, ErrorCode::InUse),
        Ok(_) => panic!("a second first instance must fail"),
    }
    // A squatter that created the name first makes our start fail the same way.
    l.stop();
    let Endpoint::Pipe(name) = &ep else { unreachable!() };
    let w = wide(name);
    let squat = unsafe { CreateNamedPipeW(w.as_ptr(), PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED, PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT, PIPE_UNLIMITED_INSTANCES, 4096, 4096, 0, null()) };
    assert_ne!(squat, INVALID_HANDLE_VALUE);
    let (relay3, _) = FakeRelay::echo();
    let (_, sink3) = status_log();
    match Listener::start(&ep, &dir, relay3, sink3) {
        Err(e) => assert_eq!(e.code, ErrorCode::InUse),
        Ok(_) => panic!("a squatted name must fail with in_use"),
    }
    assert!(!dir.join("mcp-token").exists(), "no token is written for a refused start");
    unsafe { CloseHandle(squat) };
}

// @covers US-101-AC2
#[test]
fn us_101_ac2_remote_clients_are_rejected_while_a_pipe_without_the_flag_accepts_them() {
    let host = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "localhost".into());
    // Control: a pipe created without PIPE_REJECT_REMOTE_CLIENTS accepts a client that comes in over the
    // network path (\\<host>\pipe\…), so that path really is a remote client here.
    let control = format!(r"\\.\pipe\page-one-mcp-control-{}", std::process::id());
    let w = wide(&control);
    let ctl = unsafe { CreateNamedPipeW(w.as_ptr(), PIPE_ACCESS_DUPLEX, PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT, PIPE_UNLIMITED_INSTANCES, 4096, 4096, 0, null()) };
    assert_ne!(ctl, INVALID_HANDLE_VALUE);
    let remote_control = control.replacen(r"\\.\", &format!(r"\\{host}\"), 1);
    let control_open = open(&remote_control, GENERIC_READ | GENERIC_WRITE);
    assert!(control_open.is_ok(), "control pipe over {remote_control}: error {:?}; the runner cannot make a remote pipe client", control_open.err());
    unsafe {
        CloseHandle(control_open.unwrap());
        CloseHandle(ctl);
    }

    let dir = temp_dir("remote");
    let ep = test_endpoint(&dir);
    let Endpoint::Pipe(name) = &ep else { unreachable!() };
    let (relay, _) = FakeRelay::echo();
    let (_, sink) = status_log();
    let l = Listener::start(&ep, &dir, relay, sink).unwrap();
    let remote = name.replacen(r"\\.\", &format!(r"\\{host}\"), 1);
    assert!(open(&remote, GENERIC_READ | GENERIC_WRITE).is_err(), "the same client is refused by Page One's pipe");
    assert!(open(name, GENERIC_READ | GENERIC_WRITE).is_ok(), "a local client is accepted");
    l.stop();
}
