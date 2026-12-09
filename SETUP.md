# Page One — setup guide

**For the owner.** No coding session reads this. Follow it top to bottom. Nothing here needs a terminal until part C.

Rough time: part A, 5 minutes. Part B is the routine you repeat for each session. Part C, about 30 minutes, once.

## What you do and what sessions do

- **Sessions** write code, tests, and documents, and open pull requests. They cannot see the app, publish a release, or add secrets.
- **You** start sessions, approve plans, merge pull requests, hold the update key, publish releases, and do the manual checks.

## Part A · Before the first session (S0)

### A1 · Check the repository exists
**Why:** every session works inside it.
**Where:** your web browser.
**Steps:**
1. Open `https://github.com/mdalfianahmad/page-one`.
2. You should see files including `PRD.md`, `SESSIONS.md`, and `CLAUDE.md`.

**Verify:** the page shows "Public" next to the repository name.

### A2 · Let Claude Code use the repository
**Why:** a cloud session can only open repositories it has been given access to.
**Steps:**
1. Start a new Claude Code session.
2. When asked which repository to work in, choose `mdalfianahmad/page-one`.
3. If it is not in the list, Claude Code shows a way to grant GitHub access. Follow it, and include `page-one`.

**Verify:** in that session, type `List the files in the repository root.` You should get the same file names as in A1. Then close that session. It was only a test.

### A3 · Decide on a licence (can wait until first public release)
**Why:** a public repository with no licence file means nobody else is legally allowed to reuse the code, even though they can read it. That is a legal choice and it is yours. This guide is not legal advice.
**Steps:** on the repository page choose **Add file**, then **Create new file**, type `LICENSE` as the name. GitHub then offers **Choose a license template**. MIT and Apache-2.0 are the common permissive choices. GPL-3.0 requires anyone who distributes a changed version to share their changes.
**Verify:** a `LICENSE` file appears in the file list.

### A4 · Nothing else
There are no accounts to create, no keys yet, no paid services. Go to part B and run S0.

## Part B · The routine for every session

Do this once per row of the table in `SESSIONS.md`, in the order shown there.

1. Open `SESSIONS.md` on GitHub and find the session's section.
2. Start a new Claude Code session on `mdalfianahmad/page-one`.
3. Set the model that section names. Do this before pasting.
4. Copy the whole grey block for that session and paste it.
5. The session replies with a plan and waits. Read the plan. Reply `OK` if it matches the scope in the prompt, or tell it what to change.
6. Leave it to work. It may stop to ask a question listed under "STOP AND ASK". Answer it.
7. When it finishes, read the line that starts `VERDICT`.
8. If the verdict is "Session complete", start another **new** session, set it to Opus, and paste the "Review prompt" from the end of `SESSIONS.md`, with the pull request number in place of `<NUMBER>`. The number is in the link the first session gave you, after `/pull/`.
9. If the review ends `VERDICT: merge`:
   1. Open the pull request link in your browser.
   2. Scroll to the bottom. Wait until the checks show green ticks.
   3. Press **Merge pull request**, then **Confirm merge**.
10. If a verdict is "NOT DONE" or "do not merge": answer once in the same session only if it is a one-line decision. Otherwise close it, start a fresh session, and use the "Follow-up template" from `SESSIONS.md`.

**What "green ticks" means:** GitHub runs the project's tests automatically on every pull request. A green tick means they passed. A red cross means something failed; do not merge. Paste the pull request link into a fresh session and ask what failed.

**The five parallel sessions (S2, W-A, W-B, W-C, W-D):** after S1 is merged, start all five, each in its own session, and run steps 3 to 9 for each. Order of merging does not matter.

## Part C · After S2 is merged: the update key and the first test releases

S2 writes `docs/RELEASING.md` with the exact commands, checked against the current Tauri documentation. Follow that file. This is what it will have you do, so nothing is a surprise:

1. **Generate the update key** on your Mac, with one terminal command. It creates two things: a private key (secret) and a public key (not secret).
2. **Back up the private key and its password** somewhere outside this computer. If you lose them, apps already installed can never be updated automatically again; people would have to reinstall by hand.
3. **Add two secrets to the repository.** On GitHub: the repository's **Settings**, then **Secrets and variables**, then **Actions**, then **New repository secret**. The names are `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. **Put the public key into the app's configuration**, by editing one file on GitHub.
5. **Publish two dummy versions**, 0.0.1 then 0.0.2, to prove the app can update itself.
6. **Do the manual checks** `US-004-MC1`, `US-004-MC2`, and `US-006-MC2` on your Mac and your Windows machine, and write the results in `MANUAL.md`.

If the update check fails on a platform because the app is unsigned, that platform switches to the fallback: a notice with a download link. That is planned for, not a failure of the build. Tell the next session which platform, so it sets the fallback flag.

## Part D · Manual checks

`MANUAL.md` lists 21 checks only a person can do. Each says when it is due. Most are due once, before the first public release. Fill in the result, the date, and the app version.

## Part E · After S13

Do the QA pass described at the end of the plan section in `SESSIONS.md`: install the build, go through every screen once, and write one list of problems.

## Troubleshooting

- **A session says a file named in its prompt is missing.** An earlier session was not merged. Check the pull requests page for one still open.
- **A session wants to add a dependency or change `PRD.md`.** It should have stopped to ask. Say no unless you understand why, and bring the question back to planning.
- **Checks stay yellow for a long time.** Mac and Windows app builds take a while. Under 30 minutes is normal.
- **A pull request shows "This branch has conflicts".** Do not press anything. Start a fresh session, paste the link, and ask it to explain the conflict without changing anything.
- **A session goes on for many turns fixing its own work.** Stop it. Use the follow-up template in a fresh session. Long repair conversations are the most expensive way to work.
- **You are unsure whether a session is done.** It is done only if its last message lists every gate item with evidence and a verdict. Anything else is not done.
