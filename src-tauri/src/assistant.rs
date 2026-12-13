//! AI assistants: the `assistant_*` commands and `app://assistant-*` events (CONTRACTS.md 11.7).
//! Only adapts the `mcpbridge` crate: its `Listener` does the channel, the handshake, the limits, and
//! the schema validation; the relay here hands each validated call to the webview as
//! `app://assistant-request` and waits for `assistant_respond`. Nothing listens until
//! `assistant_set_enabled(true)`; quitting stops it (`Assistant::shutdown` on `RunEvent::Exit`), and so
//! does `app_relaunch` before it restarts (`mcpbridge::stop_before_restart`).

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use fileio::{ErrorKind, FileError};
use mcpbridge::{ClientConfig, ErrorCode, Listener, Relay, Status, ToolError};
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

type Outcome = Result<Value, ToolError>;
type Pending = Arc<Mutex<HashMap<u32, Sender<Outcome>>>>;

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// The app's version, from `package.json` (the file `tauri.conf.json` takes its version from), for the
/// `serverInfo` of `--mcp`.
pub fn app_version() -> String {
    serde_json::from_str::<Value>(include_str!("../../package.json")).ok().and_then(|v| v["version"].as_str().map(str::to_string)).unwrap_or_default()
}

/// Managed state: the listener while listening, the last start error, and the calls waiting for the webview.
#[derive(Default)]
pub struct Assistant {
    listener: Mutex<Option<Listener>>,
    error: Mutex<Option<ToolError>>,
    pending: Pending,
    next_id: Arc<AtomicU32>,
}

impl Assistant {
    fn status(&self) -> Status {
        match lock(&self.listener).as_ref() {
            Some(l) => Status { listening: true, clients: l.clients(), error: None },
            None => Status { listening: false, clients: 0, error: lock(&self.error).clone() },
        }
    }

    /// The listener, if listening, taken out of the state (stopping it is the caller's job).
    pub fn take_listener(&self) -> Option<Listener> {
        lock(&self.listener).take()
    }

    /// Stops listening, if it is: every connection is closed, the socket file and token removed.
    pub fn shutdown(&self) {
        let listener = self.take_listener();
        if let Some(l) = listener {
            l.stop();
        }
        // Calls still waiting get their answer from the listener (`disabled`); drop the waits.
        lock(&self.pending).clear();
    }
}

/// `AssistantRequest` (CONTRACTS.md 11.8).
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AssistantRequest {
    request_id: u32,
    tool: String,
    args: Value,
}

/// Emits each validated call to the webview and waits for its `assistant_respond`.
struct WebviewRelay {
    app: AppHandle,
    pending: Pending,
    next_id: Arc<AtomicU32>,
}

impl Relay for WebviewRelay {
    fn call(&self, tool: &str, args: Value, timeout: Duration) -> Outcome {
        let request_id = self.next_id.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
        let (tx, rx) = mpsc::channel();
        lock(&self.pending).insert(request_id, tx);
        let sent = self.app.emit("app://assistant-request", AssistantRequest { request_id, tool: tool.to_string(), args });
        let outcome = match sent {
            Ok(()) => rx.recv_timeout(timeout).unwrap_or_else(|_| Err(ToolError::new(ErrorCode::Timeout, "Page One did not answer in time."))),
            Err(_) => Err(ToolError::new(ErrorCode::Internal, "The request could not reach the window.")),
        };
        lock(&self.pending).remove(&request_id);
        outcome
    }
}

fn emit_status(app: &AppHandle, status: &Status) {
    let _ = app.emit("app://assistant-status", status);
}

/// `true` starts listening if it is not already; `false` stops. A start failure comes back in
/// `status.error`, not as a rejection. Run off the main thread: stopping waits for connections to close.
#[tauri::command(async)]
pub fn assistant_set_enabled(app: AppHandle, enabled: bool) -> Status {
    let state = app.state::<Assistant>();
    if !enabled {
        state.shutdown();
        *lock(&state.error) = None;
        let status = state.status();
        emit_status(&app, &status);
        return status;
    }
    let mut slot = lock(&state.listener);
    if slot.is_none() {
        let relay = WebviewRelay { app: app.clone(), pending: state.pending.clone(), next_id: state.next_id.clone() };
        let events = app.clone();
        let started = mcpbridge::user_endpoint().and_then(|(endpoint, settings)| Listener::start(&endpoint, &settings, relay, move |s: Status| emit_status(&events, &s)));
        match started {
            Ok(l) => {
                *slot = Some(l);
                *lock(&state.error) = None;
            }
            Err(e) => *lock(&state.error) = Some(e),
        }
    }
    drop(slot);
    let status = state.status();
    emit_status(&app, &status);
    status
}

#[tauri::command]
pub fn assistant_status(app: AppHandle) -> Status {
    app.state::<Assistant>().status()
}

/// `{command, args: ["--mcp"]}`: the running executable, canonicalised, without a Windows verbatim prefix.
#[tauri::command]
pub fn assistant_client_config() -> Result<ClientConfig, FileError> {
    mcpbridge::current_client_config().map_err(|e| FileError::new(ErrorKind::Io, e.message, None))
}

/// The webview's answer to `app://assistant-request`: `{ok: Json}` or `{error: {code, message}}`.
/// An unknown or expired `requestId` is ignored.
#[tauri::command]
pub fn assistant_respond(app: AppHandle, request_id: u32, outcome: Value) {
    let answer: Outcome = match (outcome.get("ok"), outcome.get("error")) {
        (Some(ok), _) => Ok(ok.clone()),
        (None, Some(e)) => Err(ToolError::new(ErrorCode::parse(e["code"].as_str().unwrap_or("")), e["message"].as_str().unwrap_or(""))),
        (None, None) => Err(ToolError::new(ErrorCode::Internal, "The window sent an answer with neither ok nor error.")),
    };
    let state = app.state::<Assistant>();
    let waiting = lock(&state.pending).remove(&request_id);
    if let Some(tx) = waiting {
        let _ = tx.send(answer);
    }
}
