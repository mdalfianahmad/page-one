# Notes

Handoff between sessions. Each session appends a section of at most 20 lines: what exists now, what the next session can rely on, anything deferred. Name environment variables, never their values. Parallel sessions write to `notes/<session>.md` instead; S3 merges those in here.

## Prep (before S0)
- Repository holds planning documents, mockups, one fixture, and the three scripts in `scripts/`. No code yet.
- Update endpoint is fixed: `https://github.com/mdalfianahmad/page-one/releases/latest/download/latest.json`.
- Owner has not yet generated the update signing key. Until `docs/RELEASING.md` exists (S2) and the owner follows it, the public key in the app configuration is a throwaway.
- The build runs unattended as a chain of chats, one step each (`AUTOPILOT.md`). Nobody answers questions mid-session: decide from the PRD and record it, or return BLOCKED.
