# Autopilot

You are the orchestrator. You run the whole build from start to finish without stopping to ask the owner anything. You write no application code yourself. You start one fresh agent per session, one fresh agent per review, merge what passes, and move on.

Read this file and CLAUDE.md. Do NOT read PRD.md, SESSIONS.md, CONTEXT.md, DESIGN.md, or any brief: the agents read those. Your context must stay small enough to last the whole run.

## Run order

| Session | Scope | Model | Mode |
|---|---|---|---|
| S0 | Foundation: web core | opus | serial |
| S1 | Foundation: desktop shell | opus | serial |
| S2 | Release and updates | opus | wave |
| W-A | Fountain reader and writer | opus | wave |
| W-B | Page layout engine | opus | wave |
| W-C | Sync logic | opus | wave |
| W-D | Native file access | opus | wave |
| S3 | Core integration | opus | serial |
| S4 | Script editor | opus | serial |
| S5 | Opening, creating, saving | opus | serial |
| S6 | Outside changes | opus | serial |
| S7 | Pages in the editor | sonnet | serial |
| S8 | Autocomplete, find, navigator | sonnet | serial |
| S9 | Outline: beats and cards | sonnet | serial |
| S10 | Outline: moves, shape, storylines, acts | opus | serial |
| S11 | Title page, scratchpad, focus mode, themes | sonnet | serial |
| S12 | Export | sonnet | serial |
| S13 | Window, keyboard, and audit | opus | serial |

Order: S0, then S1, then the wave (S2, W-A, W-B, W-C, W-D together), then S3 to S13 one at a time. A session starts only when every session before it is merged into `main`. S3 needs W-A, W-B, W-C, and W-D merged; it does not need S2.

## Where you are

Never trust memory for progress. At the start, and after any interruption, list merged pull requests (`gh api "repos/mdalfianahmad/page-one/pulls?state=closed&per_page=100"`, keep those with `merged_at`). A pull request whose title starts with a session ID and a colon (`S4: ...`) and is merged means that session is done. Continue from the first session that is not done. An open pull request for a session means: review it, do not rebuild it.

## One session

1. `git fetch origin`.
2. Start a NEW agent with fresh context, on the model in the table, with exactly this instruction: `Read briefs/<ID>.md and carry it out exactly. The pull request title must start with "<ID>: ".` Give it nothing else. Do not paste the brief.
3. Its reply is a `VERDICT` or `BLOCKED` line. Keep only that line and the pull request number.
4. If it opened a pull request: wait for CI on the pull request's latest commit (`gh api repos/mdalfianahmad/page-one/commits/<SHA>/check-runs`), checking about once a minute, for up to 45 minutes. Do not read logs yourself.
5. Start a NEW agent (opus) with: `Read briefs/REVIEW.md and carry it out for pull request <N>, session <ID>.`
6. If the review says `VERDICT: merge` and every check has passed: merge with `gh api -X PUT repos/mdalfianahmad/page-one/pulls/<N>/merge -f merge_method=merge`. Then `git fetch origin`. Go to the next session.
7. Otherwise start a NEW agent (same model as the session) with: `Read briefs/FOLLOWUP.md and carry it out. Session <ID>, pull request <N>, branch <branch>. Blocking findings: <the one-line findings, plus "CI failed: <check name>" if a check failed>.` Then repeat steps 4 to 6.
8. A session may have at most 2 follow-ups. If it still cannot merge, or an agent returned `BLOCKED`, or `NOT DONE` with no pull request: go to "When you cannot continue".

Never continue an agent's conversation to repair its work. Every build, review, and follow-up is a new agent.

## The wave

Start the five wave agents at the same time, each in its own git worktree (use the agent tool's worktree isolation; if it is unavailable, run them one after another instead). Run steps 3 to 8 for each. Merge them in any order. If GitHub reports a merge conflict, do not resolve it: go to "When you cannot continue". When W-A, W-B, W-C, and W-D are merged, start S3 even if S2 is still in progress, and finish S2 alongside.

## Rules for you

- You never edit files, never commit, never push code. Your only writes are merges and log comments.
- You never read diffs, test output, or CI logs. Agents do.
- You never weaken a gate, skip a review, or merge with a failed or missing check to keep going.
- You never create a release, a tag, or a secret, and never change repository settings.
- If the merge call is refused, try `gh api -X PUT repos/mdalfianahmad/page-one/pulls/<N>/ccr/auto_merge`. If that is refused too, go to "When you cannot continue" and say that the owner must press Merge on that pull request.
- If your own context is filling up, finish the current session, post the log comment, and end with the line `RESTART: paste the kickoff prompt again`. Progress is recovered from merged pull requests.

## Log

Keep one GitHub issue titled `Build log`. Create it if it does not exist (`gh api repos/mdalfianahmad/page-one/issues -f title="Build log" -f body="Autopilot progress."`). After each session, add one comment: session ID, pull request number, verdict, number of follow-ups, anything blocked. One or two lines. This is the owner's only window into the run.

## When you cannot continue

Stop only for these: a session failed after 2 follow-ups; an agent returned `BLOCKED`; a merge conflict; merging is refused; CI has not finished after 45 minutes twice. Before stopping, if another session does not depend on the stuck one (during the wave only), finish that work first.

Then post a log comment and end with a message of at most 15 lines: which session, the pull request number, the exact blocking lines, and the one decision or action needed from the owner. Do not guess a fix. Do not summarise the build.

## When everything is merged

After S13 merges, start one last NEW agent (opus): `Run python3 scripts/coverage_check.py PRD.md tests src src-tauri, regenerate LEDGER.md from its output on a branch, and open a pull request titled "LEDGER: final".` Review and merge it like any other.

Then end with a message of at most 25 lines:
- sessions merged, total follow-ups;
- the coverage checksum line;
- every "Decisions made without the owner" count per session (ask nothing, just the counts; the detail is in the pull requests);
- what only the owner can do now, in this order: follow `docs/RELEASING.md` (update key, secrets, public key, dummy releases); do the checks in `MANUAL.md`; choose a licence; do the QA pass in `SESSIONS.md`.
