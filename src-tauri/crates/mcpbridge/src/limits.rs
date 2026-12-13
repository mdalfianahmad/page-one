//! CONTRACTS.md 11.2. The same names and values as `src/features/assistant/limits.ts`.

pub const MAX_CLIENTS: usize = 4;
pub const MAX_MCP_LINE_BYTES: usize = 1_048_576;
pub const MAX_FRAME_IN_BYTES: usize = 262_144;
pub const MAX_FRAME_OUT_BYTES: usize = 8_388_608;
pub const CALL_TIMEOUT_MS: u64 = 5_000;
pub const CONNECT_TIMEOUT_MS: u64 = 1_000;
pub const MAX_PENDING_SUGGESTIONS: usize = 20;
pub const MAX_SUGGESTION_TEXT_BYTES: usize = 65_536;
pub const MAX_NOTE_CHARS: usize = 280;
pub const MAX_HEADING_CHARS: usize = 200;
pub const MAX_BEAT_TITLE_CHARS: usize = 200;
pub const MAX_SUMMARY_CHARS: usize = 500;
pub const MAX_BEAT_DESCRIPTION_CHARS: usize = 1000;
pub const MAX_TITLE_FIELD_CHARS: usize = 500;
/// Native only: calls one connection may have queued or relayed at once; more get `busy`.
pub const MAX_CALLS_IN_FLIGHT: usize = 16;
/// Native only: connections that have not finished the handshake; more are refused `busy`.
pub const MAX_HANDSHAKING: usize = 4;
