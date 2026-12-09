# Page One — session plan

**For the owner.** No coding session reads this file. It explains the plan. The build itself runs from one prompt.

## Who reads what

| File | Read by | When |
|---|---|---|
| `CLAUDE.md` | every session, automatically | every turn |
| `PRD.md` | every session | only the sections its prompt names |
| `CONTRACTS.md` | sessions after S0 | written by S0; exact signatures |
| `TESTING.md`, `DESIGN.md`, `design/` | sessions | when their prompt names them |
| `briefs/` | one agent each | the orchestrator points each agent at its brief |
| `AUTOPILOT.md` | the orchestrator | once, at the start |
| `NOTES.md`, `notes/` | sessions | start and end of each session |
| `SESSIONS.md` (this file) | you | when you start each session |
| `SETUP.md` | you | once before S0, then as it tells you |
| `MANUAL.md` | you | when a manual check is due |
| `LEDGER.md` | you | to see how much is built |
| `CONTEXT.md` | you, or a curious reader | never required |

## The order

```
S0  Foundation: web core
 |
S1  Foundation: desktop shell
 |
 +--> S2   Release and updates        \
 +--> W-A  Fountain reader and writer  |
 +--> W-B  Page layout engine          |  run these five at the same time
 +--> W-C  Sync logic                  |  (their files do not overlap)
 +--> W-D  Native file access         /
 |
S3  Core integration        (after all of W-A to W-D are merged; S2 may still be open)
S4  Script editor
S5  Opening, creating, saving
S6  Outside changes
S7  Pages in the editor
S8  Autocomplete, find, navigator
S9  Outline: beats and cards
S10 Outline: moves, shape, storylines, acts
S11 Title page, scratchpad, focus mode, themes
S12 Export
S13 Window, keyboard, and audit
 |
QA pass by you, then two or three fix sessions
```

Each session assumes every session above it is merged and CI is green on `main`.

## The sessions

| # | Scope | Criteria | Model | Mode |
|---|---|---|---|---|
| S0 | Foundation: web core | 12 | Opus (top tier) | serial |
| S1 | Foundation: desktop shell | 3 | Opus (top tier) | serial |
| S2 | Release and updates | 29 | Opus (top tier) | parallel |
| W-A | Fountain reader and writer | 15 | Opus (top tier) | parallel |
| W-B | Page layout engine | 6 | Opus (top tier) | parallel |
| W-C | Sync logic | 12 | Opus (top tier) | parallel |
| W-D | Native file access | 9 | Opus (top tier) | parallel |
| S3 | Core integration | 10 | Opus (top tier) | serial |
| S4 | Script editor | 25 | Opus (top tier) | serial |
| S5 | Opening, creating, saving | 32 | Opus (top tier) | serial |
| S6 | Outside changes | 28 | Opus (top tier) | serial |
| S7 | Pages in the editor | 9 | Sonnet (mid tier) | serial |
| S8 | Autocomplete, find, navigator | 14 | Sonnet (mid tier) | serial |
| S9 | Outline: beats and cards | 21 | Sonnet (mid tier) | serial |
| S10 | Outline: moves, shape, storylines, acts | 21 | Opus (top tier) | serial |
| S11 | Title page, scratchpad, focus mode, themes | 17 | Sonnet (mid tier) | serial |
| S12 | Export | 13 | Sonnet (mid tier) | serial |
| S13 | Window, keyboard, and audit | 7 | Opus (top tier) | serial |

Model choice follows risk, not size. Opus for anything where a mistake loses text, breaks the file format, or is hard to undo, and for the final audit. Sonnet for screens built against a clear specification.

Ledger: S0, S3, and S13 regenerate `LEDGER.md`. To check progress at any time, ask any session to run `python3 scripts/coverage_check.py PRD.md tests src src-tauri`.

## How the build runs

One prompt. Start a Claude Code session on `mdalfianahmad/page-one`, set the model to Opus, and paste:

````text
Read AUTOPILOT.md and CLAUDE.md, then run the build as AUTOPILOT.md says. Start from wherever the merged pull requests show the build has reached. Do not ask me anything and do not stop until AUTOPILOT.md says to stop.
````

That session is the orchestrator. It writes no code. For each row of the table it starts a new agent with fresh context and tells it to read its brief in `briefs/`. When that agent opens a pull request, the orchestrator waits for the automatic checks, starts another new agent to review it, and merges if the review passes. If the review fails, a third new agent fixes exactly what the review found. Then the next session starts. The five parallel sessions run at the same time.

You approve nothing in between. Agents that hit a question decide it from the PRD and write the decision in the pull request under "Decisions made without the owner".

**Watching it:** the repository's Issues tab has one issue called "Build log". One line is added per session.

**It stops only if:** a session still fails after two fix attempts; an agent reports it is blocked (for example it would need a new dependency or a change to the PRD); GitHub refuses a merge. Its last message then says exactly what it needs from you.

**If the session ends or runs out of room:** start a new session and paste the same prompt. It works out where it got to from the merged pull requests.

**Running one session by hand** (only if you ever need to): start a session and type `Read briefs/S4.md and carry it out exactly.` with the brief you want.

## What prep already checked

- **Buildability review:** 9 defects found in the PRD and fixed in `PRD.md` before any session ran. The main ones: file access rules that would have blocked the app's own temporary and recovery files; criteria that named "the packaged app on macOS 12 and Windows 10" which no cloud session can observe (now an in-app self-test in CI plus your manual checks); a log, a notice component, and a settings store that stories relied on but none created; an "empty scene heading" that Fountain cannot store; a rule that would have made the app rewrite a file the writer had not touched; undefined clocks for the 10-minute and 24-hour rules; no protection against reading a file while an AI tool is halfway through writing it; scene summaries placed where other Fountain apps would not recognise the heading; and counts shown in several places with no single owner.
- **Coherence check:** every one of the 283 automated criteria has exactly one owning session. Four criteria were moved because their original session ran before the thing they test existed. Beat templates moved from S9 to S5 because creating a script needs them first.
- **Disjointness:** `scripts/check_disjoint.py scripts/wave-manifest.json` reports all five parallel sessions disjoint.

## Things no session does

- Merging is done by the orchestrator, never by a build or review agent.
- Publishing a release, pushing a version tag, adding repository secrets, generating the update key. These are yours; `docs/RELEASING.md` (written by S2) gives the steps.
- The 21 manual checks in `MANUAL.md`.
- Choosing a licence for the repository.

## After the last session: the QA pass

No session can see the app. Every screen was checked by structure and in test browsers, not by eye. So:

1. Install the build from CI on your Mac and your Windows machine.
2. Go through every screen and flow once, at a small and a large window size, in light and dark. Write every problem into **one** list. Do not send them to a session one at a time.
3. Bring the list back here. It gets clustered into two or three fresh fix sessions, the same way this plan was made.

If the same visual defect shows up on several screens, it is fixed once in the shared component.

## Where the prompts are

Each session's brief is a file in `briefs/` (`S0.md`, `W-A.md`, and so on), plus `REVIEW.md` and `FOLLOWUP.md`. The orchestrator's own instructions are `AUTOPILOT.md`. You never need to paste any of them.
