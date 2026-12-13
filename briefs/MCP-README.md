# AI assistants (MCP): build order

Plan: PRD.md "AI assistants (MCP)" (US-100 to US-107), CONTRACTS.md section 11, DESIGN.md "AI assistant panel". `AUTOPILOT.md` is unchanged; these briefs are not in its order.

| Brief | Builds | Criteria | Starts when |
|---|---|---|---|
| `M1.md` | Native: crate `mcpbridge` (MCP over stdio, local socket or pipe, handshake, schemas), `--mcp` mode, `assistant_*` commands and events, CI | 20 | every session in `AUTOPILOT.md`'s order is merged |
| `M2.md` | Web logic: driver, setting, startup, request handler, suggestions store, staleness, log, setting description | 25 | same as M1 |
| `M3.md` | Web panel: switch, config snippets and Copy, suggestion list, Accept / Reject / Accept all, notice, View menu command, e2e, the description and memory sentence | 9 | M1 and M2 are both merged |

Order: **M1 and M2 in parallel, then M3.** M1 and M2 have disjoint file scopes (M1: `src-tauri/**`, `scripts/mcp-smoke.mjs`, `.github/workflows/ci.yml`, `TESTING.md`, `tests/config/mcp-ci.test.ts`; M2: `src/**` and `tests/features/assistant`, `tests/platform`) and meet only at the names fixed in CONTRACTS.md 11.4 to 11.8. Run them one after the other if parallel chats are not available; the result is the same.

To run them: one fresh chat per brief, each told to carry out `briefs/<ID>.md` exactly, pull request titled `<ID>: …`, reviewed and merged with `briefs/REVIEW.md` like any other session. To run them under autopilot instead, the owner appends `M1, M2, M3` to the order line in `AUTOPILOT.md` (autopilot runs one at a time).

After M3: the owner adds `US-100-MC1` to `MANUAL.md` and checks it on a Mac and a Windows machine with Claude Desktop.
