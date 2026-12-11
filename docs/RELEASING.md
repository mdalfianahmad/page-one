# Releasing Page One

For the owner. Do the steps in order, one at a time. Commands run in a terminal at the repository root, after `npm ci`. Commands were checked against the Tauri 2 updater documentation (v2.tauri.app/plugin/updater).

## 1. Generate the update key (once)

The update key signs update packages so the app only installs updates made by you. It is not an Apple or Microsoft code-signing certificate.

1. In the repository folder, install the dependencies first (`npm ci`), then run:
   ```
   npx tauri signer generate -w ~/.tauri/page-one.key
   ```
   If npm says "could not determine executable to run", the dependencies are not installed or you are not in the repository folder. Without installing, this works too: `npx @tauri-apps/cli@2.13.0 signer generate -w ~/.tauri/page-one.key`.
2. When asked, type a password and remember it. Store it in your password manager.
3. Check that two files now exist: `~/.tauri/page-one.key` (private, never share or commit) and `~/.tauri/page-one.key.pub` (public).
4. Back up `~/.tauri/page-one.key` somewhere safe. If you lose it, installed copies can never update again.

## 2. Add the two secrets (once)

1. Open github.com/mdalfianahmad/page-one → **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `TAURI_SIGNING_PRIVATE_KEY`. Value: the whole content of `~/.tauri/page-one.key` (on macOS: `pbcopy < ~/.tauri/page-one.key`, then paste). Save.
3. **New repository secret** again. Name: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Value: the password from step 1. Save.

The release workflow reads only these two secrets, only in its build step, and never prints them.

## 3. Replace the public key in the configuration (once)

1. Print the public key: `cat ~/.tauri/page-one.key.pub`. If zsh shows a `%` at the end, that is the shell's end-of-line marker, not part of the key.
2. Open `src-tauri/tauri.conf.json`. Replace the value of `plugins.updater.pubkey` with that text, exactly, on one line. It is the key's content, not a file path.
3. Commit on a branch, open a pull request, and merge it after checks pass.

## 4. Release dummy version 0.0.1

1. On a branch, set `"version": "0.0.1"` in `package.json` (the app reads its version from there). Merge it.
2. Tag the merge commit and push the tag:
   ```
   git checkout main && git pull
   git tag v0.0.1
   git push origin v0.0.1
   ```
3. Open **Actions → Release**. Wait until it is green. It runs CI, builds and self-tests on macOS and Windows, then creates a **draft** release.
4. Open **Releases → v0.0.1 (Draft)**. Check it has the `.dmg`, the `-setup.exe`, the `.app.tar.gz` with its `.sig`, the `-setup.exe.sig`, and `latest.json`.
5. Click **Edit → Publish release**. Publishing is what makes it visible to the updater.
6. Install 0.0.1 on your Mac and your Windows machine from that release (see `docs/INSTALL.md`). Open it. Change the theme, open a script so it is in recent files, and work long enough that a snapshot exists.

## 5. Release dummy version 0.0.2

1. Repeat step 4.1 to 4.5 with `0.0.2` and tag `v0.0.2`.

## 6. Manual checks after the update

**US-006-MC2 — end to end.** On each machine, with 0.0.1 still installed:
1. Quit and reopen Page One (or wait: it checks at launch). Within a minute, the notice **Update ready** appears.
2. Choose **Restart now**. The app restarts with the same script open.
3. Open **Help**: it shows **Version 0.0.2**. Record pass or fail and the OS version.

**US-004-MC1 — nothing lost.** After that update, on each machine: the theme you chose, your recent files, and the script's snapshots are still there. Record pass or fail.

**US-004-MC2 — no new warning.** After that update, quit and launch the app again on each machine. No new macOS "cannot be checked" message or Windows SmartScreen warning appears. Record pass or fail. If a platform fails, it must use the fallback: in `.github/workflows/release.yml`, set that platform's `fallback: '1'`, and say so in `docs/INSTALL.md` under "Platforms that use the fallback".

## Every later release

1. Set the new version in `package.json`, merge, tag `v<version>`, push the tag.
2. Wait for the draft, fill in the notes, do the manual checks in `MANUAL.md`, then publish.

Never publish a release whose workflow run was not green.
