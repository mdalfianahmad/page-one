//! The running app's side of the channel (CONTRACTS.md 11.4): accepts at most `MAX_CLIENTS`, checks
//! each client's proof, refuses frames over the limit before parsing them, validates every call
//! against its schema, and relays it with a timeout. Generic over `Relay`, so it is tested with a fake.

use std::collections::VecDeque;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};

use crate::endpoint::{is_hex64, random_hex32, remove_token, write_token};
use crate::limits::{CALL_TIMEOUT_MS, CONNECT_TIMEOUT_MS, MAX_CALLS_IN_FLIGHT, MAX_CLIENTS, MAX_FRAME_IN_BYTES, MAX_FRAME_OUT_BYTES, MAX_HANDSHAKING};
use crate::proto::{self, Frame};
use crate::sys::{ServerSocket, Stream};
use crate::{tools, Endpoint, ErrorCode, ToolError};

/// Hands a validated call to the webview and waits for its answer.
pub trait Relay: Send + Sync + 'static {
    fn call(&self, tool: &str, args: Value, timeout: Duration) -> Result<Value, ToolError>;
}

/// `AssistantStatus` (CONTRACTS.md 11.8).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Status {
    pub listening: bool,
    pub clients: usize,
    pub error: Option<ToolError>,
}

/// Timeouts, injected by tests; the defaults are CONTRACTS.md 11.2.
#[derive(Debug, Clone, Copy)]
pub struct ListenerOptions {
    pub call_timeout: Duration,
    pub connect_timeout: Duration,
}

impl Default for ListenerOptions {
    fn default() -> Self {
        Self { call_timeout: Duration::from_millis(CALL_TIMEOUT_MS), connect_timeout: Duration::from_millis(CONNECT_TIMEOUT_MS) }
    }
}

enum Ev {
    Frame(Vec<u8>),
    TooLarge,
    Eof,
    Answer(u64, Result<Value, ToolError>),
    Stop,
}

struct Conn {
    tx: Sender<Ev>,
    thread: JoinHandle<()>,
    /// False for a connection accepted only to be refused with `busy`.
    counted: bool,
}

struct Shared {
    stop: AtomicBool,
    clients: AtomicUsize,
    /// Connections accepted that have not yet sent their hello (at most `MAX_HANDSHAKING`).
    handshaking: AtomicUsize,
    conns: Mutex<Vec<Conn>>,
    relay: Arc<dyn Relay>,
    on_status: Box<dyn Fn(Status) + Send + Sync>,
    token: String,
    options: ListenerOptions,
}

impl Shared {
    fn report(&self) {
        if !self.stop.load(Ordering::SeqCst) {
            (self.on_status)(Status { listening: true, clients: self.clients.load(Ordering::SeqCst), error: None });
        }
    }
}

/// Listening for assistants. Nothing listens until `start`; `stop` (or dropping it) ends every
/// connection and removes the socket file and the token.
pub struct Listener {
    shared: Arc<Shared>,
    accept: Option<JoinHandle<Option<ServerSocket>>>,
    token_dir: PathBuf,
    stopped: bool,
}

impl Listener {
    pub fn start(endpoint: &Endpoint, token_dir: &Path, relay: impl Relay, on_status: impl Fn(Status) + Send + Sync + 'static) -> Result<Listener, ToolError> {
        Self::start_with(endpoint, token_dir, relay, on_status, ListenerOptions::default())
    }

    pub fn start_with(endpoint: &Endpoint, token_dir: &Path, relay: impl Relay, on_status: impl Fn(Status) + Send + Sync + 'static, options: ListenerOptions) -> Result<Listener, ToolError> {
        let mut socket = ServerSocket::bind(endpoint)?;
        let token = match random_hex32() {
            Ok(t) => t,
            Err(e) => {
                socket.remove();
                return Err(e);
            }
        };
        if let Err(e) = write_token(token_dir, &token) {
            socket.remove();
            return Err(ToolError::new(ErrorCode::Internal, format!("Could not write the token: {e}")));
        }
        let shared = Arc::new(Shared {
            stop: AtomicBool::new(false),
            clients: AtomicUsize::new(0),
            handshaking: AtomicUsize::new(0),
            conns: Mutex::new(Vec::new()),
            relay: Arc::new(relay),
            on_status: Box::new(on_status),
            token,
            options,
        });
        let s = shared.clone();
        let accept = std::thread::spawn(move || {
            while let Some(stream) = socket.accept(&s.stop) {
                accept_one(&s, stream);
            }
            Some(socket)
        });
        Ok(Listener { shared, accept: Some(accept), token_dir: token_dir.to_path_buf(), stopped: false })
    }

    /// Clients that passed the handshake and are still connected.
    pub fn clients(&self) -> usize {
        self.shared.clients.load(Ordering::SeqCst)
    }

    /// Stops listening: every in-flight call is answered `disabled`, every connection gets `closing`
    /// and is closed, and the socket file and the token are removed. Does not wait for the webview.
    pub fn stop(mut self) {
        self.halt();
    }

    fn halt(&mut self) {
        if self.stopped {
            return;
        }
        self.stopped = true;
        self.shared.stop.store(true, Ordering::SeqCst);
        let socket = self.accept.take().and_then(|t| t.join().ok()).flatten();
        let conns: Vec<Conn> = std::mem::take(&mut *self.shared.conns.lock().unwrap_or_else(|e| e.into_inner()));
        for c in &conns {
            let _ = c.tx.send(Ev::Stop);
        }
        for c in conns {
            let _ = c.thread.join();
        }
        if let Some(socket) = socket {
            socket.remove();
        }
        remove_token(&self.token_dir, &self.shared.token);
    }
}

/// The order `app_relaunch` follows. The restart's arguments are checked first (a refusal stops
/// nothing and restarts nothing); then listening stops (connections closed, in-flight calls `disabled`,
/// socket file and token removed); only then does `restart` run. A restart exits the process without
/// `RunEvent::Exit`, so this is the only cleanup the assistant gets on that path.
pub fn stop_before_restart<A, E, R>(checked: Result<A, E>, take_listener: impl FnOnce() -> Option<Listener>, restart: impl FnOnce(A) -> R) -> Result<R, E> {
    let args = checked?;
    if let Some(listener) = take_listener() {
        listener.stop();
    }
    Ok(restart(args))
}

impl Drop for Listener {
    fn drop(&mut self) {
        self.halt();
    }
}

fn accept_one(shared: &Arc<Shared>, mut stream: Stream) {
    let mut conns = shared.conns.lock().unwrap_or_else(|e| e.into_inner());
    conns.retain(|c| !c.thread.is_finished());
    // A connection that has not sent its hello holds two threads until the handshake timeout; cap them
    // so silent connections cannot pile up. The over-limit one is refused at once, with no thread.
    if shared.handshaking.load(Ordering::SeqCst) >= MAX_HANDSHAKING {
        use std::io::Write;
        let _ = stream.write_all(&proto::line(&proto::refused(ErrorCode::Busy, REFUSED_HANDSHAKING)));
        stream.shutdown();
        return;
    }
    // Count the handshake only once the connection can actually start, so a failed clone (often a
    // file-handle shortage during a flood) never leaves the count raised for good.
    let Ok(read_half) = stream.try_clone() else {
        stream.shutdown();
        return;
    };
    shared.handshaking.fetch_add(1, Ordering::SeqCst);
    let counted = conns.iter().filter(|c| c.counted).count() < MAX_CLIENTS;
    let (tx, rx) = mpsc::channel();
    let reader_tx = tx.clone();
    let reader = std::thread::spawn(move || {
        let mut r = BufReader::with_capacity(64 * 1024, read_half);
        loop {
            let ev = match proto::read_frame(&mut r, MAX_FRAME_IN_BYTES) {
                Ok(Frame::Line(l)) => Ev::Frame(l),
                Ok(Frame::TooLarge) => Ev::TooLarge,
                Ok(Frame::Eof) | Err(_) => Ev::Eof,
            };
            let last = !matches!(ev, Ev::Frame(_));
            if reader_tx.send(ev).is_err() || last {
                return;
            }
        }
    });
    let s = shared.clone();
    let loop_tx = tx.clone();
    let thread = std::thread::spawn(move || {
        Connection { shared: &s, stream, tx: loop_tx, counted, authed: false, handshaking: true, queue: VecDeque::new(), in_flight: None, seq: 0 }.run(rx);
        let _ = reader.join();
    });
    conns.push(Conn { tx, thread, counted });
}

struct Connection<'a> {
    shared: &'a Arc<Shared>,
    stream: Stream,
    tx: Sender<Ev>,
    counted: bool,
    authed: bool,
    /// Still counted in `Shared::handshaking` (until the hello is answered or the connection ends).
    handshaking: bool,
    queue: VecDeque<(u32, String, Value)>,
    /// The call the webview is answering: (sequence, call id, deadline).
    in_flight: Option<(u64, u32, Instant)>,
    seq: u64,
}

const REFUSED_AUTH: &str = "The proof does not match the token.";
const REFUSED_BUSY: &str = "Page One already has the most assistants it allows connected.";
const REFUSED_HANDSHAKING: &str = "Too many connections are waiting to complete the handshake.";
const CALLS_BUSY: &str = "Too many calls are waiting on this connection.";
const REFUSED_PROTOCOL: &str = "Expected a version 1 hello.";
const DISABLED: &str = "Listening stopped while the call was in flight.";
const TIMED_OUT: &str = "Page One did not answer in time.";

impl Connection<'_> {
    fn end_handshake(&mut self) {
        if std::mem::take(&mut self.handshaking) {
            self.shared.handshaking.fetch_sub(1, Ordering::SeqCst);
        }
    }

    fn send(&mut self, v: &Value) -> bool {
        use std::io::Write;
        self.stream.write_all(&proto::line(v)).is_ok()
    }

    /// Checks the first frame: a version 1 hello whose proof matches the token.
    fn check_hello(&self, frame: &[u8]) -> Result<String, ErrorCode> {
        let v: Value = serde_json::from_slice(frame).map_err(|_| ErrorCode::Protocol)?;
        let nonce = v["nonce"].as_str().filter(|n| is_hex64(n));
        let proof = v["proof"].as_str();
        let (Some(nonce), Some(proof)) = (nonce, proof) else {
            return Err(ErrorCode::Protocol);
        };
        if v["type"] != "hello" || v["protocol"] != json!(proto::PROTOCOL) {
            return Err(ErrorCode::Protocol);
        }
        if !proto::same(proof, &proto::client_proof(&self.shared.token, nonce)) {
            return Err(ErrorCode::AuthFailed);
        }
        Ok(nonce.to_string())
    }

    /// Runs one connection until it ends. Returns after the stream is shut down.
    fn run(mut self, rx: mpsc::Receiver<Ev>) {
        let hello_by = Instant::now() + self.shared.options.connect_timeout;
        loop {
            let deadline = if self.authed { self.in_flight.map(|f| f.2) } else { Some(hello_by) };
            let ev = match deadline {
                Some(d) => match rx.recv_timeout(d.saturating_duration_since(Instant::now())) {
                    Ok(ev) => Some(ev),
                    Err(RecvTimeoutError::Timeout) => None,
                    Err(RecvTimeoutError::Disconnected) => Some(Ev::Eof),
                },
                None => Some(rx.recv().unwrap_or(Ev::Eof)),
            };
            let keep_going = match ev {
                None if !self.authed => false, // no hello in time
                None => self.deadline_passed(),
                Some(Ev::Frame(f)) if !self.authed => self.hello(&f),
                Some(Ev::Frame(f)) => self.call_frame(&f),
                Some(Ev::Answer(seq, outcome)) => self.answer(seq, outcome),
                Some(Ev::TooLarge) => {
                    self.send(&proto::closing(ErrorCode::TooLarge));
                    false
                }
                Some(Ev::Eof) => false,
                Some(Ev::Stop) => {
                    self.stop();
                    false
                }
            };
            if !keep_going {
                break;
            }
        }
        self.end_handshake();
        self.stream.shutdown();
        if self.authed {
            self.shared.clients.fetch_sub(1, Ordering::SeqCst);
            self.shared.report();
        }
    }

    fn hello(&mut self, frame: &[u8]) -> bool {
        self.end_handshake();
        match self.check_hello(frame) {
            Err(code) => {
                let message = if code == ErrorCode::AuthFailed { REFUSED_AUTH } else { REFUSED_PROTOCOL };
                self.send(&proto::refused(code, message));
                false
            }
            Ok(_) if !self.counted => {
                self.send(&proto::refused(ErrorCode::Busy, REFUSED_BUSY));
                false
            }
            Ok(nonce) => {
                // Counted before the welcome goes out, so a client that has its welcome is in the count.
                self.authed = true;
                self.shared.clients.fetch_add(1, Ordering::SeqCst);
                self.shared.report();
                self.send(&proto::welcome(&proto::app_proof(&self.shared.token, &nonce)))
            }
        }
    }

    /// A frame after the handshake must be a call: `{"type":"call","id":<u32>,"tool":…,"args":{…}}`.
    fn call_frame(&mut self, frame: &[u8]) -> bool {
        let parsed: Option<(u32, String, Value)> = serde_json::from_slice::<Value>(frame).ok().and_then(|v| {
            let id = v["id"].as_u64().and_then(|i| u32::try_from(i).ok())?;
            let tool = v["tool"].as_str()?.to_string();
            (v["type"] == "call").then(|| (id, tool, v.get("args").cloned().unwrap_or_else(|| json!({}))))
        });
        let Some(call) = parsed else {
            self.send(&proto::closing(ErrorCode::Protocol));
            return false;
        };
        // At most MAX_CALLS_IN_FLIGHT per connection (queued plus the one relayed). A call over the limit
        // is answered `busy` at once, ahead of the queued answers, and never reaches the relay.
        if self.queue.len() + usize::from(self.in_flight.is_some()) >= MAX_CALLS_IN_FLIGHT {
            let busy = Err(ToolError::new(ErrorCode::Busy, CALLS_BUSY));
            return self.send(&proto::result(call.0, &busy));
        }
        self.queue.push_back(call);
        self.next()
    }

    /// Starts the next queued call if none is in flight. Calls that fail validation are answered here
    /// and never reach the relay.
    fn next(&mut self) -> bool {
        while self.in_flight.is_none() {
            let Some((id, tool, args)) = self.queue.pop_front() else {
                return true;
            };
            if let Err(e) = tools::validate(&tool, &args) {
                if !self.send(&proto::result(id, &Err(e))) {
                    return false;
                }
                continue;
            }
            self.seq += 1;
            let seq = self.seq;
            let timeout = self.shared.options.call_timeout;
            let relay = self.shared.relay.clone();
            let tx = self.tx.clone();
            std::thread::spawn(move || {
                let outcome = relay.call(&tool, args, timeout);
                let _ = tx.send(Ev::Answer(seq, outcome));
            });
            self.in_flight = Some((seq, id, Instant::now() + timeout));
        }
        true
    }

    fn answer(&mut self, seq: u64, outcome: Result<Value, ToolError>) -> bool {
        let Some((current, id, _)) = self.in_flight else {
            return true; // a late answer to a call that already timed out
        };
        if current != seq {
            return true;
        }
        self.in_flight = None;
        let mut frame = proto::result(id, &outcome);
        if outcome.is_ok() && serde_json::to_vec(&frame).map_or(0, |v| v.len()) > MAX_FRAME_OUT_BYTES {
            frame = proto::result(id, &Err(ToolError::new(ErrorCode::TooLarge, "The answer is larger than the channel allows.")));
        }
        self.send(&frame) && self.next()
    }

    fn deadline_passed(&mut self) -> bool {
        match self.in_flight {
            Some((_, id, deadline)) if Instant::now() >= deadline => {
                self.in_flight = None;
                self.send(&proto::result(id, &Err(ToolError::new(ErrorCode::Timeout, TIMED_OUT)))) && self.next()
            }
            _ => true,
        }
    }

    fn stop(&mut self) {
        let disabled: Result<Value, ToolError> = Err(ToolError::new(ErrorCode::Disabled, DISABLED));
        if let Some((_, id, _)) = self.in_flight.take() {
            self.send(&proto::result(id, &disabled));
        }
        while let Some((id, _, _)) = self.queue.pop_front() {
            self.send(&proto::result(id, &disabled));
        }
        self.send(&proto::closing(ErrorCode::Disabled));
    }
}
