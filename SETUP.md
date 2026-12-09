# Page One — setup guide

**For the owner.** No coding session reads this. Follow it top to bottom. Nothing here needs a terminal until part C.

Rough time: part A, 5 minutes. Part B, one paste. Part C, about 30 minutes, once, after the build.

## What you do and what sessions do

- **The build** runs by itself from one prompt: agents write code and tests, review each other's pull requests, and merge what passes. They cannot see the app, publish a release, or add secrets.
- **You** start it once, then hold the update key, publish releases, and do the manual checks.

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
There are no accounts to create, no keys yet, no paid services. Go to part B.

## Part B · Start the build

One prompt runs everything.

1. Start a new Claude Code session on `mdalfianahmad/page-one`.
2. Set the model to Opus.
3. Paste this and send it:

```text
Read AUTOPILOT.md and CLAUDE.md, then run the build as AUTOPILOT.md says. Start from wherever the merged pull requests show the build has reached. Do not ask me anything and do not stop until AUTOPILOT.md says to stop.
```

4. Leave it running. It builds session by session, each in a fresh agent, reviews each one with another fresh agent, and merges what passes.

**To see progress:** open the repository on GitHub, choose **Issues**, open "Build log".

**If it stops with a question:** its last message says which session, and the one thing it needs. Bring that message back to planning.

**If the session ends on its own:** start a new session and paste the same prompt. It continues from where the merged pull requests show it got to.

## Part C · After the build: the update key and the first test releases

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

- **The run stopped and says a session is blocked.** Do not try to fix it in that session. Bring its last message back to planning.
- **The run stopped and says the owner must press Merge.** Open the pull request it names on GitHub, check the ticks at the bottom are green, press **Merge pull request**, then **Confirm merge**. Then paste the kickoff prompt again.
- **Nothing has been added to "Build log" for over an hour.** Mac and Windows app builds are slow, but not that slow. Start a new session and paste the kickoff prompt; it resumes.
- **A pull request shows "This branch has conflicts".** Do not press anything. The run will have stopped. Bring the message back to planning.
