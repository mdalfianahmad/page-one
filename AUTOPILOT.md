# Autopilot

The build runs as a chain of chats. Each chat has a fresh context, does exactly ONE step, starts the next chat, and ends. Nobody is available to answer questions. Do not use subagents for the step itself: this chat is the session.

Read this file and CLAUDE.md first. Read nothing else until your step tells you to.

## Order

S0, S1, S2, W-A, W-B, W-C, W-D, S3, S4, S5, S6, S7, S8, S9, S10, S11, S12, S13, then LEDGER. One at a time. A session starts only when every session before it is merged into `main`.

## 1. Find your step

Never trust memory. Read the state from GitHub:

- Merged: `gh api "repos/mdalfianahmad/page-one/pulls?state=closed&per_page=100"`, keep those with `merged_at`. A merged pull request titled `<ID>: ...` means that session is done.
- Open: `gh api "repos/mdalfianahmad/page-one/pulls?state=open"`.
- Log: the issue titled `Build log` (create it if missing: `gh api repos/mdalfianahmad/page-one/issues -f title="Build log" -f body="Autopilot progress."`). If its last comment starts with `STOPPED`, and the owner has not commented after it, end now without doing anything.

Then pick the first that applies:

| State | Your step |
|---|---|
| An open pull request titled `<ID>: ...`, and its last `REVIEW` comment is missing or names an older commit than the head | REVIEW |
| An open pull request whose last `REVIEW` comment names the head commit and says `do not merge` | FOLLOW-UP |
| No open pull request, and a session in the order is not merged | BUILD the first such session |
| Every session merged, no merged `LEDGER: final` | LEDGER |
| Everything merged | FINISH |

## 2. Do the step

**BUILD.** `git fetch origin`. Read `briefs/<ID>.md` and carry it out exactly. The pull request title must start with `<ID>: `. If you end with BLOCKED, or NOT DONE with no pull request, go to "Stop".

**REVIEW.** Read `briefs/REVIEW.md` and carry it out for that pull request. You did not write this code. Then:
- Checks still running: do not merge. Log `WAIT <ID> <SHA>`. If the log already holds 6 `WAIT` lines for this commit, go to "Stop". Otherwise start the next chat 10 minutes from now and end.
- Verdict `merge` and every check passed: merge with `gh api -X PUT repos/mdalfianahmad/page-one/pulls/<N>/merge -f merge_method=merge`. If refused, go to "Stop" and say the owner must press Merge on that pull request.
- Verdict `do not merge`, or a check failed: if the pull request already has 3 `REVIEW ... do not merge` comments, go to "Stop". Otherwise continue to step 3.

**FOLLOW-UP.** Read `briefs/FOLLOWUP.md` and carry it out for that pull request.

**LEDGER.** Run `python3 scripts/coverage_check.py PRD.md tests src src-tauri`, regenerate `LEDGER.md` from its output on a new branch, open a pull request titled `LEDGER: final`.

**FINISH.** Log `DONE`. End with at most 20 lines: sessions merged; the coverage checksum line; what only the owner can do now, in this order: follow `docs/RELEASING.md` (update key, secrets, public key, dummy releases); do the checks in `MANUAL.md`; choose a licence; do the QA pass in `SESSIONS.md`. Do not start another chat.

## 3. Log, start the next chat, end

1. Add one comment to `Build log`: step, session ID, pull request number, result. One line.
2. Start the next chat. Search your tools for one that schedules a task which starts a FRESH session in this environment (for example `create_trigger` with a one-time run; load it with tool search if it is deferred). Schedule one run, 2 minutes from now, on this repository, with exactly this prompt:

```text
Read AUTOPILOT.md and CLAUDE.md, then do the one step AUTOPILOT.md gives this chat, start the next chat as it says, and end. Do not ask me anything.
```

3. If no such tool exists or the call fails, end with the single line `NEXT: start a new chat and paste the kickoff prompt`.
4. End. Your final message is at most 4 lines: the step, the result, and whether the next chat was scheduled.

Never do a second step in the same chat. Never continue in this chat to repair your own work.

## Rules

- A chat that built or fixed a pull request never reviews or merges it. Only a REVIEW chat merges.
- Never weaken a gate, skip a review, or merge with a failed or missing check.
- Never create a release, a tag, or a secret, and never change repository settings.
- A merge conflict is never resolved by a REVIEW chat: go to "Stop".

## Stop

Log one comment starting with `STOPPED`: the session, the pull request number, the exact blocking lines, and the one decision or action needed from the owner. Do not start another chat. Do not guess a fix. End with the same text, at most 15 lines.

The owner restarts the chain by commenting on `Build log` and pasting the kickoff prompt in a new chat.
