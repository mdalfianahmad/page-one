// Limits shared with the native side (CONTRACTS.md 11.2; Rust `mcpbridge::limits`). Same names and values.
export const MAX_CLIENTS = 4;
export const MAX_MCP_LINE_BYTES = 1048576;
export const MAX_FRAME_IN_BYTES = 262144;
export const MAX_FRAME_OUT_BYTES = 8388608;
export const CALL_TIMEOUT_MS = 5000;
export const CONNECT_TIMEOUT_MS = 1000;
export const MAX_PENDING_SUGGESTIONS = 20;
export const MAX_SUGGESTION_TEXT_BYTES = 65536;
export const MAX_NOTE_CHARS = 280;
export const MAX_HEADING_CHARS = 200;
export const MAX_BEAT_TITLE_CHARS = 200;
export const MAX_SUMMARY_CHARS = 500;
export const MAX_BEAT_DESCRIPTION_CHARS = 1000;
export const MAX_TITLE_FIELD_CHARS = 500;
/** The body's schema `maxLength` (CONTRACTS.md 11.6). */
export const MAX_BODY_CHARS = 65536;
