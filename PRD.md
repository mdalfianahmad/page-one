# Page One — PRD

## Overview
A desktop screenwriting app for Apple silicon Macs and x64 Windows. Tab and Enter move between script elements and the app lays the script out in standard screenplay format. The script is one plain-text Fountain file that the app saves and reloads automatically, so an AI coding tool can edit the same file while it is open. Background, goals, and rejected alternatives are in `CONTEXT.md`, which no session needs to read.

Criterion IDs ending `-ACn` are automated and must be named by a test. IDs ending `-MCn` are manual checks done by the owner and listed in `MANUAL.md`; no session closes them. IDs are permanent: never renumber, never reuse; a dropped criterion is marked `(removed)` in place.

## Story index
Read this table to find a section. Do not read the whole file.

| ID | Title | Section |
|---|---|---|
| US-001 | Install on macOS (Apple silicon) | Distribution and updates |
| US-002 | Install on Windows | Distribution and updates |
| US-003 | First launch | Opening, creating, saving |
| US-004 | Update without losing anything | Distribution and updates |
| US-005 | Uninstall | Distribution and updates |
| US-006 | Automatic update | Distribution and updates |
| US-007 | Sleep, reboot, and crash | Opening, creating, saving |
| US-008 | Control updates | Distribution and updates |
| US-009 | Fallback when self-update is not possible | Distribution and updates |
| US-010 | Create a script | Opening, creating, saving |
| US-011 | Open a script | Opening, creating, saving |
| US-012 | Open an imperfect file | Opening, creating, saving |
| US-013 | Switch scripts | Opening, creating, saving |
| US-020 | Move between elements with Enter and Tab | Script editor |
| US-021 | Choose an element directly | Script editor |
| US-022 | See what the next key will do | Script editor |
| US-023 | Automatic upper case | Script editor |
| US-024 | Automatic parenthetical | Script editor |
| US-025 | Autocomplete | Autocomplete, find, navigator |
| US-026 | Emphasis | Script editor |
| US-027 | Undo and redo | Script editor |
| US-028 | Copy and paste | Script editor |
| US-029 | Find | Autocomplete, find, navigator |
| US-030 | Zoom | Pages in the editor |
| US-031 | Scene navigator | Autocomplete, find, navigator |
| US-040 | Standard layout | Page layout |
| US-041 | Page breaks | Page layout |
| US-042 | Page breaks while typing | Pages in the editor |
| US-043 | Paper size | Pages in the editor |
| US-050 | See the plan | Outline: beats and cards |
| US-051 | Manage beats | Outline: beats and cards |
| US-052 | Mark a beat done | Outline: beats and cards |
| US-053 | Write an empty beat | Outline: beats and cards |
| US-054 | Scene summaries | Outline: beats and cards |
| US-055 | Move scenes | Outline: moves, shape, storylines, acts |
| US-056 | Unassigned scenes | Outline: beats and cards |
| US-057 | Story shape | Outline: moves, shape, storylines, acts |
| US-058 | Storylines | Outline: moves, shape, storylines, acts |
| US-059 | Act breaks | Outline: moves, shape, storylines, acts |
| US-113 | Fixed scenes | Outline: moves, shape, storylines, acts |
| US-060 | Title page | Title page, scratchpad, focus, themes |
| US-061 | Scratchpad | Title page, scratchpad, focus, themes |
| US-062 | Enter focus mode | Title page, scratchpad, focus, themes |
| US-063 | Leave focus mode | Title page, scratchpad, focus, themes |
| US-064 | Themes | Title page, scratchpad, focus, themes |
| US-070 | Automatic saving | Opening, creating, saving |
| US-071 | Safe saving | Native file access |
| US-072 | Round-trip fidelity | Fountain file format |
| US-073 | An AI tool edits the open script | Outside changes |
| US-074 | The writer edits while an AI tool is working | Outside changes |
| US-075 | An AI tool edits while the app is closed | Outside changes |
| US-076 | Snapshots | Outside changes |
| US-077 | Format guide for AI tools | Outside changes |
| US-078 | The file goes missing | Opening, creating, saving |
| US-079 | File access is limited | Native file access |
| US-080 | Export PDF | Export |
| US-081 | Export plain text | Export |
| US-090 | Settings persist | Foundation services |
| US-091 | Window sizes | Window and keyboard |
| US-092 | Keyboard access | Window and keyboard |
| US-099 | Menus in the macOS menu bar | Window and keyboard |
| US-093 | Diagnostic log | Foundation services |
| US-094 | Notices | Foundation services |
| US-095 | In-app self-test | Foundation services |
| US-096 | Derived story data | Derived story data |
| US-097 | Merge and save scheduling logic | Sync logic |
| US-098 | Reading Fountain files | Fountain file format |
| US-100 | Allow AI assistants | AI assistants (MCP) |
| US-101 | A local-only channel | AI assistants (MCP) |
| US-102 | Connect an assistant with `--mcp` | AI assistants (MCP) |
| US-103 | The assistant reads the open script | AI assistants (MCP) |
| US-104 | The assistant suggests edits | AI assistants (MCP) |
| US-105 | Review suggestions | AI assistants (MCP) |
| US-106 | Stale suggestions | AI assistants (MCP) |
| US-107 | Privacy and the log | AI assistants (MCP) |
| US-108 | Let AI write without asking | AI assistants (MCP) |
| US-109 | The assistant writes the title page | AI assistants (MCP) |
| US-110 | The assistant saves the script | AI assistants (MCP) |
| US-111 | The assistant starts a new script | AI assistants (MCP) |
| US-112 | The writing tools in the MCP server | AI assistants (MCP) |

## Shared contracts
Only things used by more than one section. Exact TypeScript and Rust signatures live in `CONTRACTS.md`, written by session S0 from this section.

**Document model** (`src/core/model`), the single in-memory form every module uses:
- `Doc = {titlePage: {key, value}[], blocks: Block[], paper: 'letter' | 'a4' | null, scratchpad: string, eol: '\n' | '\r\n', diagnostics: Diagnostic[]}`
- `Block` is one of: `{kind: 'act', id, title}`, `{kind: 'beat', id, title, description, done}`, `{kind: 'element', id, type, spans, summary?, storyline?, fixed?}`, `{kind: 'raw', id, text, reason}`. `summary`, `storyline`, and `fixed` (true or absent) exist only when `type` is `scene_heading`.
- `type` is one of `scene_heading`, `action`, `character`, `dialog`, `parenthetical`, `transition`, `shot`, `text`.
- `spans` is `{text, bold?, italic?, underline?}[]`.
- Every block may carry `src: {text}`, the exact source bytes it was read from, including trailing blank lines. Editing a block removes its `src`.
- `Diagnostic = {line, reason}`. `id` is unique within a session and is never written to the file.
- A builder (`doc()`, `heading()`, `action()`, `character()`, `dialog()`, `beat()` and so on) lets tests build documents without the Fountain reader.

**Module interfaces**
- Fountain: `read(text) -> Doc | EncodingError`, `write(doc) -> text`.
- Layout: `layout(doc, {paper}) -> {pages}` as defined in "Page layout".
- Merge: `merge3(base, ours, theirs) -> {text, conflicts: {ours}[]}`.
- Derive: `scenes(doc, layout)`, `beats(doc, layout)`, `emptyBeatCount(doc)`, `wordCount(doc)`.

**Platform drivers** (`src/platform`). Every capability outside the webview sits behind an interface with a real driver (Tauri) and a fake driver (in memory): `fs` (read, atomic write, watch, sibling files, snapshots), `dialog`, `window` (full screen, size, position, focus events, launch arguments), `updater`, `shell` (open folder, open link), `log`, `clock`. Feature code never imports Tauri directly. Unit and browser tests use the fakes; the in-app self-test uses the real ones.

**Lifecycle** (`src/platform/lifecycle`): a registry of before-quit tasks that must finish before the app quits or restarts, and `currentScriptPath()`. Saving registers the pending save here; updating calls it.

**Registries with no shared file.** Commands (`src/commands/*.ts`), settings (`src/settings/*.ts`), views (`src/views/*/index.tsx`), and self-test checks (`src/selftest/checks/*.ts`) are collected automatically from their folders. A feature adds a file; it never edits a list. Menus, the shortcut list, and the settings screen are built from these registries.

**Timing constants** (`src/core/constants.ts`), all tested with the fake clock: save debounce 1,000 ms; save maximum wait 5,000 ms; save retry 10,000 ms; outside-change settle 150 ms; stable re-read 50 ms; snapshot interval 10 minutes; snapshots kept 30; update interval 24 hours; update re-evaluation 1 hour; focus bar hide 2,000 ms.

**Clocks.** Debounces and hides use the timer clock. The snapshot interval and the update interval use the wall clock read through the `clock` driver. No rule depends on "today"; tests inject fixed times.

**Fixtures** (`fixtures/`): `late-shift.fountain` (6 scenes, 7 Story Spine beats, beats 2 and 7 empty, beat 1 done, 2 storylines, title page, scratchpad), `feature-120.fountain` (120 pages, generated by a seeded script), `messy-ai.fountain` (mixed-case names, a heading with no `INT.`, dual dialogue, a centred line, CRLF line endings).

**Target engines.** Shipped: WKWebView on macOS 12 or later (Apple silicon), WebView2 on Windows 10 21H2 or later (x64). Tested stand-ins: Playwright WebKit and Playwright Chromium on the production build, plus the in-app self-test on the macOS and Windows CI runners. Oldest syntax and API target: Safari 15.4, Chromium 110.

**Window sizes named in criteria:** smallest 1024×640, common 1440×900, largest 2560×1440.

**Design.** Visual tokens, fonts, components, and screen layouts are in `DESIGN.md`. Criteria here state behaviour; `DESIGN.md` states appearance.

## Not in version 1
No stories exist for these; do not build them: replace and replace all, spellcheck controls, pasting outside text as Fountain, an in-app "restore earlier version" list, several windows, printing, signed installers, dual dialogue, scene numbers, revision marks, other script types, `.celtx` and `.fdx` files, other interface languages.

## Foundation services

**Owns:** the platform driver interfaces and fakes, the four registries, the settings store, the notice component, the log, the self-test runner, the fixtures, the CI workflows
**Depends on:** nothing

### US-093 · Diagnostic log
As a writer, I want failures recorded, so that a problem can be diagnosed without a debugger.

**Acceptance**
- [ ] `US-093-AC1` — The app appends one timestamped line to `app.log` in its log folder for each: failed save, outside change applied, merge conflict, update check result, update install result, settings reset, and script opened with file notes (count only). Timestamps come from an injected clock in tests.
- [ ] `US-093-AC2` — The log rotates at 1 MB and keeps the 3 most recent files.
- [ ] `US-093-AC3` — The logging interface accepts paths, counts, versions, and error text, and has no parameter for script content. After running the `late-shift.fountain` open, edit, and conflict scenarios, no sentence from the fixture appears in the log.
- [ ] `US-093-AC4` — Help, then "Open log folder", opens the log folder in the system file manager.

### US-094 · Notices
As a writer, I want messages that never interrupt typing, so that the app can tell me things without stopping me.

**Acceptance**
- [ ] `US-094-AC1` — A notice appears in a fixed corner region, is announced through a polite live region, and does not move keyboard focus; with the cursor in the editor, typing continues into the editor while a notice appears.
- [ ] `US-094-AC2` — A notice can be dismissed with its close button. A notice raised with the same key as a visible one replaces it instead of stacking.
- [ ] `US-094-AC3` — At most 3 notices are visible; further ones collapse into a "+n more" control that expands the list.
- [ ] `US-094-AC4` — No feature shows a modal dialog of its own. The only modal surfaces are operating system file dialogs.

### US-095 · In-app self-test
As the owner, I want the built app to test itself inside its real webview, so that passing tests in Node and desktop browsers are not mistaken for proof on the shipped runtime.

**Acceptance**
- [ ] `US-095-AC1` — Launching the built app with `--self-test <result path>` runs every registered check inside the app's webview, writes a JSON result (check name, pass or fail, detail) to the path, and exits with code 0 only if every check passed.
- [ ] `US-095-AC2` — With `--self-test-fail` added, one built-in check fails on purpose and the exit code is not 0. CI runs this once per workflow to prove the self-test can fail.
- [ ] `US-095-AC3` — Checks are registered one file per module under `src/selftest/checks/`; adding a file adds a check with no edit to any shared file.
- [ ] `US-095-AC4` — CI runs the self-test on the macOS and Windows runners for every pull request that changes `src-tauri/**`, `src/core/**`, `src/selftest/**`, or the dependency manifests, and for every release build.
- [ ] `US-095-AC5` — The production web build is compiled for Safari 15.4 and Chromium 110 as the oldest engines, and a CI scan fails the build if the output uses a newer syntax or API. The scan is shown failing once by planting a newer API in a throwaway branch.

### US-090 · Settings persist
As a writer, I want my preferences remembered, so that I set them once.

**Acceptance**
- [ ] `US-090-AC1` — Every value registered in the settings registry persists across launches, and a registered setting that is absent from the file takes its declared default.
- [ ] `US-090-AC2` — A corrupt or unreadable settings file is replaced with defaults at launch, the unreadable file is kept beside it with a `.bad` suffix, and a notice says so.

## Distribution and updates

**Owns:** the update state machine and its interface, the release workflow, `docs/INSTALL.md`, `docs/RELEASING.md`
**Depends on:** platform drivers (`updater`, `clock`, `log`), notices, settings registry

Update source: a static `latest.json` on the latest published GitHub Release, with entries for `darwin-aarch64` and `windows-x86_64`. Update packages are signed with the update key (separate from operating system code signing). The app is built for Apple silicon Macs and x64 Windows only. Version numbers are three numbers with no suffix.

### US-001 · Install on macOS (Apple silicon)
As a writer, I want to install the app on my Mac, so that I can start writing.

**Acceptance**
- [ ] `US-001-AC1` — The bundle configuration targets `aarch64-apple-darwin` only, sets the minimum system version to 12.0, and uses ad-hoc signing (signing identity `-`). A test reads the configuration and asserts all three.
- [ ] `US-001-AC2` — On the macOS CI runner, the release build produces a `.dmg`, and the built app passes the in-app self-test (US-095) with exit code 0.
- [ ] `US-001-MC1` — The `.dmg` opens and shows the app and an Applications shortcut. Owner checks on his Mac before each release. (manual check, see MANUAL.md)
- [ ] `US-001-MC2` — After the documented unblock step, the app launches on the owner's Apple silicon Mac. Owner records the macOS version in the release notes, before each release. (manual check, see MANUAL.md)
- [ ] `US-001-MC3` — `docs/INSTALL.md` shows the macOS unblock step with screenshots taken on a named macOS version. Owner checks before first public release. (manual check, see MANUAL.md)
- [ ] `US-001-MC4` — No administrator password is requested during install. Owner checks before first public release. (manual check, see MANUAL.md)

### US-002 · Install on Windows
As a writer, I want to install the app on my Windows PC, so that I can start writing.

**Acceptance**
- [ ] `US-002-AC1` — The bundle configuration builds an x64 NSIS installer in current-user mode with the WebView2 download bootstrapper, and declares the `.fountain` file association. A test reads the configuration and asserts each.
- [ ] `US-002-AC2` — On the Windows CI runner, the release build produces the installer, a silent install succeeds, and the installed app passes the in-app self-test (US-095) with exit code 0.
- [ ] `US-002-MC1` — After "More info" then "Run anyway", installation completes on the owner's Windows machine without administrator rights. Owner records the Windows version in the release notes, before each release. (manual check, see MANUAL.md)
- [ ] `US-002-MC2` — With WebView2 missing and no internet connection, the installer stops with a message that names WebView2. Owner checks once if a clean Windows machine is available; otherwise recorded as not checked. (manual check, see MANUAL.md)
- [ ] `US-002-MC3` — Installing does not take `.fountain` files away from another app already set as their default. Owner checks once on Windows and once on macOS. (manual check, see MANUAL.md)

### US-004 · Update without losing anything
As a writer, I want any update to keep my settings and scripts, so that updating is safe.

**Acceptance**
- [ ] `US-004-AC1` — A settings file written by an earlier version loads without error and keeps theme, default paper size, zoom, recent files, and the automatic-update choice.
- [ ] `US-004-AC2` — A settings file containing keys this version does not know loads without error, keeps every known value, and writes the unknown keys back unchanged.
- [ ] `US-004-AC3` — Snapshots are stored outside the application bundle and install folder, in the per-user data folder; a test asserts the resolved snapshots path is not inside the app's install path.
- [ ] `US-004-MC1` — After an automatic update from dummy version 0.0.1 to 0.0.2, theme, recent files, and snapshots are intact, on the owner's Mac and Windows machine. Owner checks during S1. (manual check, see MANUAL.md)
- [ ] `US-004-MC2` — After that automatic update, the app launches without a new operating system warning on the owner's Mac and Windows machine. Owner checks during S1 and again before first public release. A platform that fails this uses US-009. (manual check, see MANUAL.md)

### US-005 · Uninstall
As a writer, I want to remove the app, so that nothing is left running.

**Acceptance**
- [ ] `US-005-AC1` — `docs/INSTALL.md` names the settings, snapshots, and log folders for each platform so the writer can delete them by hand; a test asserts the paths in the document equal the paths the app resolves.
- [ ] `US-005-AC2` — The app registers no background service, helper, or scheduled task; a test asserts the bundle configuration and plugin list contain none.
- [ ] `US-005-MC1` — Uninstalling removes the app and leaves every script file untouched. Owner checks once per platform. (manual check, see MANUAL.md)
- [ ] `US-005-MC2` — No process of the app remains after uninstall. Owner checks once per platform. (manual check, see MANUAL.md)

### US-006 · Automatic update
As a writer, I want the app to update itself, so that I always have the latest version without downloading anything.

**Acceptance**
- [ ] `US-006-AC1` — With the installed version 1.0.0 and the update source reporting 1.0.1, the app starts a check at launch, downloads the update in the background, and shows a notice "Update ready" that does not take focus.
- [ ] `US-006-AC2` — The 24-hour rule compares the stored wall-clock time of the last completed check with the current time. It is evaluated at launch, on wake, and once an hour while the app is open. A stored time in the future counts as due. Tested with an injected clock, never by waiting.
- [ ] `US-006-AC3` — Typing, saving, and outside-change reloading continue to work during the download.
- [ ] `US-006-AC4` — The app never quits or restarts by itself while a script is open.
- [ ] `US-006-AC5` — Choosing "Restart now" runs every registered before-quit task to completion (the pending save is one), installs the update, and relaunches with the open script's path as its argument.
- [ ] `US-006-AC6` — Quitting with an update ready runs every registered before-quit task to completion, then installs the update. The next launch runs the new version.
- [ ] `US-006-AC7` — The Windows updater configuration sets install mode `passive`; a test reads the configuration and asserts it.
- [ ] `US-006-AC8` — An update whose signature does not match the app's public key is discarded, the installed version stays, and the log records the version offered and the verification error.
- [ ] `US-006-AC9` — `latest.json` reporting a version equal to or lower than the installed one does nothing.
- [ ] `US-006-AC10` — With no internet connection, an unreachable endpoint, or malformed `latest.json`, nothing is shown, the log records the cause, and the next check proceeds as scheduled.
- [ ] `US-006-AC11` — A download interrupted by quitting, sleep, or loss of connection leaves the installed version working; a partial download is never installed; the next check starts again.
- [ ] `US-006-MC1` — If the process is terminated during install, the next launch runs either complete 1.0.0 or complete 1.0.1. Owner checks on both platforms before first public release. (manual check, see MANUAL.md)
- [ ] `US-006-AC12` — The check and download requests contain no script content, file name, or identifier.
- [ ] `US-006-MC2` — End to end: an installed dummy version 0.0.1 updates itself to 0.0.2 from a real GitHub Release on the owner's Mac and Windows machine. Owner checks during S1. (manual check, see MANUAL.md)

### US-008 · Control updates
As a writer, I want to turn automatic updates off or check by hand, so that I decide when my tools change.

**Acceptance**
- [ ] `US-008-AC1` — A setting "Update automatically" is on by default and persists.
- [ ] `US-008-AC2` — With the setting off, the app makes no network request at any time unless the writer chooses "Check for updates".
- [ ] `US-008-AC3` — "Check for updates" reports one of: "You have the latest version (1.0.1)", "Update ready", or "Could not check" with the cause.
- [ ] `US-008-AC4` — The Help menu shows the installed version number.

### US-009 · Fallback when self-update is not possible
As a writer on a platform where unsigned self-update fails, I want to be told about new versions, so that I can update by hand.

**Acceptance**
- [ ] `US-009-AC1` — On a platform marked as fallback in the build configuration, the app checks as in US-006 and downloads nothing.
- [ ] `US-009-AC2` — A notice says a newer version exists, gives its number, and links to the release page.
- [ ] `US-009-AC3` — The notice can be dismissed and does not reappear for that version.
- [ ] `US-009-MC1` — `docs/INSTALL.md` states which platforms, if any, use the fallback. Owner checks at each release. (manual check, see MANUAL.md)

## Fountain file format

**Owns:** `src/core/fountain` (reader, writer), the file conventions below, `messy-ai.fountain` expectations
**Depends on:** document model

The script file is UTF-8 Fountain with the extension `.fountain`. Existing line endings are preserved; new files use LF.

- Title page keys: `Title`, `Credit` (Byline), `Author`, `Source` (Based on), `Copyright`, `Contact`. Unknown keys are kept and written back.
- Act break: `# Act title`.
- Beat: `## Beat name`. The next paragraph may be `= description`. The paragraph after that may be `[[beat: done]]`.
- Scene: a scene heading with a blank line before and after it, as standard Fountain requires. The next paragraph may be `= summary`. The paragraph after that may be `[[storyline: Name]]`. The paragraph after that may be `[[fixed]]`.
- Paragraphs are separated by one blank line. The description, summary, and marker paragraphs are optional, and always in that order.
- Shot: an upper-case action line ending with `[[shot]]`. Text: an action line ending with `[[text]]`.
- Emphasis: `**bold**`, `*italic*`, `_underline_`.
- Forcing markers are written only where plain text would be read back as a different element: `.` scene heading, `!` action, `@` character, `>` transition.
- Paper size and scratchpad: one comment block at the very end of the file:

```
/* page-one
paper: letter
scratchpad:
free text, any number of lines
*/
```

A `*/` inside scratchpad text is written as `*\/` and read back as `*/`.

Writing rule: a block that has not been edited since it was read is written back byte-for-byte from its original source text. Only edited or new blocks are written in canonical form. A document with no edits serialises to exactly the bytes that were read.

Story Spine template beats, in order: `Once upon a time`, `Every day`, `Until one day`, `Because of that`, `Because of that`, `Until finally`, `And ever since then`. Templates are data files, one per template.

### US-098 · Reading Fountain files
As an AI-assisted writer, I want any Fountain file read into the right elements, so that what an AI tool wrote is what I see.

**Acceptance**
- [ ] `US-098-AC1` — Title page keys before the first blank line are read in order with their values; an indented continuation line extends the previous value, so a multi-line `Contact` is one value.
- [ ] `US-098-AC2` — A line starting `# ` is an act break. A line starting `## ` is a beat; if the next paragraph is a `= ` line it is the beat's description, and if the paragraph after that (or the next paragraph, when there is no description) is `[[beat: done]]` it sets the done flag.
- [ ] `US-098-AC3` — A line starting with `INT`, `EXT`, `EST`, `INT./EXT`, `INT/EXT`, or `I/E` followed by a dot or space, in any letter case, with a blank line before and after it, is a Scene Heading; so is a line forced with a leading `.` followed by a letter or digit. If the next paragraph is a `= ` line it is the scene's summary, and if the paragraph after that (or the next paragraph, when there is no summary) is `[[storyline: Name]]` it sets the storyline.
- [ ] `US-098-AC4` — An upper-case line with a blank line before it and a non-blank line after it is a Character, including an extension such as `(V.O.)`; a line forced with `@` is a Character in any case. Lines after it are Dialog, except a line wrapped in round brackets, which is a Parenthetical, until a blank line.
- [ ] `US-098-AC5` — An upper-case line ending in `TO:` with blank lines around it is a Transition; so is a line forced with a leading `>` that does not end with `<`.
- [ ] `US-098-AC6` — Any other paragraph is Action; a leading `!` forces Action and is not part of the text. An Action line ending in `[[shot]]` is a Shot and one ending in `[[text]]` is a Text, with the marker removed from the text.
- [ ] `US-098-AC7` — `**bold**`, `*italic*`, `***bold italic***`, and `_underline_` become emphasis on the enclosed text; a backslash-escaped marker stays a literal character.
- [ ] `US-098-AC8` — A final comment block beginning `/* page-one` supplies `paper` (`letter` or `a4`) and the scratchpad text. Any other comment block is kept as an unsupported block.
- [ ] `US-098-AC9` — Dual dialogue (`^`), lyrics (`~`), centred text (`> <`), forced page breaks (`===`), scene numbers (`#1#`), sections of level 3 or deeper, and synopsis or note paragraphs that are not the ones immediately following a beat or scene heading are kept as unsupported blocks, shown as plain lines, each with a file note giving its line number and reason.
- [ ] `US-098-AC10` — A short mixed-case line with a blank line before it and text directly after it is read as Action and gets a file note "possible character name not in capitals".
- [ ] `US-098-AC11` — Reading never throws: 1,000 strings from a fixed random seed, an empty file, a file of only blank lines, and a file with CRLF line endings each return a document. Invalid UTF-8 is reported as an encoding error result, not an exception.

### US-072 · Round-trip fidelity
As an AI-assisted writer, I want the app to change only what I changed, so that the AI tool's view of the file stays stable.

**Acceptance**
- [ ] `US-072-AC1` — Opening `late-shift.fountain`, editing one Action paragraph, and saving changes only that paragraph's bytes.
- [ ] `US-072-AC2` — Opening `messy-ai.fountain`, editing one paragraph, and saving leaves every other line byte-identical, including non-standard spacing and unsupported features.
- [ ] `US-072-AC3` — Opening and closing a file with no edit leaves bytes and modification time unchanged.
- [ ] `US-072-AC4` — Each element type saves and reopens as the same element, including: a Character name with lower-case letters (written with `@`), a Scene Heading with no `INT.` or `EXT.` (written with `.`), an upper-case Action line (written with `!`), a Transition not ending in `TO:` (written with `>`), a Shot, and a Text line.

## Page layout

**Owns:** `src/core/layout`, the layout golden files
**Depends on:** document model

Font: Courier Prime 12pt, fixed width, 10 characters per inch, 6 lines per inch. All layout is computed from character counts; no browser measurement is used.

| Element | Left margin (characters from page edge) | Characters per line |
|---|---|---|
| Scene Heading, Action, Shot, Text | 15 | 60 |
| Character | 35 | 40 |
| Dialog | 25 | 35 |
| Parenthetical | 30 | 30 |
| Transition | 15, right-aligned within the 60 | 60 |

Body lines per page: 52 on US Letter, 56 on A4. Column widths are the same on both papers, so line breaks never depend on paper size. Emphasis markers are not counted. Wrap at word boundaries; a word longer than the column is broken at the column width.

Page break rules:
- A Scene Heading or Shot is never the last element on a page.
- A Character line is never separated from the first line that follows it.
- A Parenthetical is never the last line on a page.
- Dialog splits across pages only if at least two lines stay and at least two move. A split adds a `(MORE)` line at Character margin under the last line and repeats the character name with ` (CONT'D)` at the top of the next page.
- Action and Text split only if at least two lines stay and at least two move. Otherwise the whole element moves.
- Page 1 has no number. Later pages show `2.`, `3.` at top right.

Engine output: `layout(doc, {paper}) -> {pages: [{number, lines: [{blockId, kind, col, text, spans}]}]}` where `kind` is an element type or `blank`, `more`, `contd`. The golden hash is the SHA-256 of the JSON of `pages` with `blockId` removed.

### US-040 · Standard layout
As a writer, I want the page laid out in screenplay format, so that the script looks professional.

**Acceptance**
- [ ] `US-040-AC1` — Each element wraps at the characters per line in the layout table; a 61-character Action line wraps to two lines, a 60-character line does not.
- [ ] `US-040-AC2` — A word longer than the column is broken at the column width.
- [ ] `US-040-AC3` — One blank line precedes every element, except none between Character, Parenthetical, and Dialog within a speech; the first element on a page has no blank line above it.
- [ ] `US-040-AC4` — The serialised layout of `late-shift.fountain` has the same SHA-256 hash as the committed golden file in Node, Playwright WebKit, Playwright Chromium, and the in-app self-test on the macOS and Windows CI runners.

### US-041 · Page breaks
As a writer, I want pages to break sensibly, so that the script reads well.

**Acceptance**
- [ ] `US-041-AC1` — US Letter pages hold 52 body lines; A4 pages hold 56.
- [ ] `US-041-AC2` — Each page break rule has a test: heading at page bottom moves; character cue stays with its first following line; parenthetical never last; a dialog block with 3 lines at a boundary moves whole; a dialog block that can leave at least 2 lines and move at least 2 splits with `(MORE)` and `(CONT'D)`; a 3-line action at a boundary moves whole.
- [ ] `US-041-AC3` — Page 1 has no number; page 2 shows `2.` at top right.
- [ ] `US-041-AC4` — `feature-120.fountain` produces the page count and the first line of every page recorded in the committed golden file, in Node, Playwright WebKit, and Playwright Chromium.

## Sync logic

**Owns:** `src/core/sync` (merge, save scheduler, snapshot policy, change detection)
**Depends on:** timing constants, `clock` driver interface

Pure logic with no file access of its own. It is driven through interfaces so every rule is tested with a fake clock and in-memory text.

### US-097 · Merge and save scheduling logic
As an AI-assisted writer, I want outside changes and my own edits combined predictably, so that neither side silently overwrites the other.

**Acceptance**
- [ ] `US-097-AC1` — Three-way merge works on paragraphs: a run of non-blank lines plus the blank lines after it. When base, ours, and theirs differ in different paragraphs, the result contains both changes and reports no conflict.
- [ ] `US-097-AC2` — When ours and theirs both changed the same paragraph differently, the result contains theirs, and the conflict list contains our version of that paragraph.
- [ ] `US-097-AC3` — When ours and theirs made the identical change, the result contains it once and reports no conflict.
- [ ] `US-097-AC4` — When theirs deleted a paragraph that ours edited, the paragraph is absent from the result and our version is in the conflict list. When ours deleted a paragraph that theirs edited, the result contains theirs and reports no conflict.
- [ ] `US-097-AC5` — When both sides inserted a paragraph at the same position, the result contains theirs first, then ours, and reports no conflict.
- [ ] `US-097-AC6` — Paragraphs neither side changed are byte-identical in the result, and the file's line ending style (LF or CRLF) is preserved.
- [ ] `US-097-AC7` — The save scheduler requests a save 1,000 ms after the last change, and during continuous changes no later than 5,000 ms after the first unsaved change. Tested with a fake clock.
- [ ] `US-097-AC8` — Saves are single-flight: a change that arrives during a save causes exactly one further save after it finishes, however many changes arrived.
- [ ] `US-097-AC9` — A file event whose content hash equals the hash of the content the app last wrote is ignored.
- [ ] `US-097-AC10` — An outside change is read 150 ms after the last file event and applied only if a second read 50 ms later is byte-identical; otherwise the wait restarts.
- [ ] `US-097-AC11` — A snapshot is due when at least 10 minutes have passed since the script's last snapshot, or the clock moved backwards. Pruning keeps the 30 highest sequence numbers.
- [ ] `US-097-AC12` — The recovery file name is `<script name>.recovered-<n>.fountain` with the lowest `n` from 1 that does not exist in the folder.

## Native file access

**Owns:** the native file module (`src-tauri/crates/fileio`), its commands, the watcher
**Depends on:** nothing

The native module contains no Tauri dependency, so its tests run with `cargo test` on any machine. Command names and signatures are fixed in `CONTRACTS.md`.

### US-071 · Safe saving
As a writer, I want a save never to damage my file, so that a crash cannot corrupt it.

**Acceptance**
- [ ] `US-071-AC1` — A save writes a temporary file in the same folder and replaces the script in one step.
- [ ] `US-071-AC2` — A native integration test force-terminates a child process at random points while it saves `feature-120.fountain`, 200 times with a fixed random seed; after each, the script file is a complete, parseable earlier or later version. It runs on the Linux, macOS, and Windows CI runners.
- [ ] `US-071-AC3` — If the disk is full or the file is read-only, the document stays open and editable, a notice gives the operating system's error text and the path, and saving retries every 10 seconds until it succeeds.
- [ ] `US-071-AC4` — Two saves never run at once; a change during a save triggers one further save after it finishes.
- [ ] `US-071-AC5` — On Windows, when the replace step fails because another program briefly holds the file, the save retries up to 5 times 50 ms apart before reporting failure.

### US-079 · File access is limited
As a writer, I want the app to touch only my scripts and its own data, so that it cannot affect other files.

**Acceptance**
- [ ] `US-079-AC1` — All file access goes through the native file module, which accepts only: a script path granted by a system dialog, drag-and-drop, launch argument, or the recent list; that script's temporary save file, `*.recovered-<n>.fountain` files, and `PAGE-ONE-FORMAT.md` in the same folder; and paths inside the app's settings, snapshots, and log folders.
- [ ] `US-079-AC2` — A request from the interface for any other path, including a path with `..` segments or a symlink that resolves outside those locations, is refused with an error, and nothing is read or written. The test calls the same command entry point the interface uses.
- [ ] `US-079-AC3` — The app's capabilities file grants the webview no direct file-system permission, and a test asserts it.
- [ ] `US-079-AC4` — The content security policy allows no remote scripts or frames, and network access only to the update endpoint's hosts; a test reads the built configuration and asserts it.

## Derived story data

**Owns:** `src/core/derive`
**Depends on:** document model, layout output

### US-096 · Derived story data
As a writer, I want scene numbers, lengths, and counts to agree everywhere, so that the outline and the script never contradict each other.

**Acceptance**
- [ ] `US-096-AC1` — A scene starts at each Scene Heading with text and ends before the next Scene Heading, beat, or act. Scenes are numbered from 1 in document order. For `late-shift.fountain` there are 6.
- [ ] `US-096-AC2` — A scene belongs to the nearest beat above it, or is Unassigned when there is none. For `late-shift.fountain` the scenes per beat are 1, 0, 2, 1, 1, 1, 0.
- [ ] `US-096-AC3` — A scene's length is the number of body lines it occupies in the layout, including the blank line before each of its elements, divided by lines per page, expressed in eighths rounded to the nearest eighth with a minimum of one eighth. A beat's length is the sum of its scenes' eighths. Lengths display as whole pages plus unreduced eighths, for example `1 4/8` and `6/8`.
- [ ] `US-096-AC4` — Beat status is No scenes when the beat has no scene, Done when it has at least one scene and the done flag, otherwise In progress.
- [ ] `US-096-AC5` — The empty-beat count reads "<n> of <m> beats have no scenes yet". For `late-shift.fountain` it is "2 of 7 beats have no scenes yet".
- [ ] `US-096-AC6` — A scene's page is the page holding its heading line.
- [ ] `US-096-AC7` — Word count is the number of whitespace-separated words in script elements, excluding summaries, beat and act lines, notes, the title page, and the scratchpad.
- [ ] `US-096-AC8` — These values come from one module, `src/core/derive`. A test scans the source tree and fails if scene numbering, lengths, statuses, or these counts are computed anywhere else.

## Script editor

**Owns:** the ProseMirror schema and its mapping to and from the document model, key handling, the element bar, the status bar hints
**Depends on:** document model, commands registry, notices

Transition table for the film script type:

| Current element | Enter | Enter on empty line | Tab | Shift+Tab |
|---|---|---|---|---|
| Scene Heading | Action | Action | Action | Action |
| Action | Action | Scene Heading | Character | Scene Heading |
| Character | Dialog | Action | Action | Action |
| Dialog | Character | Action | Parenthetical | Action |
| Parenthetical | Dialog | Dialog | Dialog | Dialog |
| Transition | Scene Heading | Action | Action | Action |
| Shot | Action | Action | Action | Action |
| Text | Text | Text | Action | Action |

Enter creates a new line of the target element. Enter on an empty line converts that line. Tab and Shift+Tab convert the current line and never insert a tab character. The table is data: one table per script type.

A new script starts with one empty Scene Heading. An empty element is never written to the file.

### US-020 · Move between elements with Enter and Tab
As a writer, I want Enter, Tab, and Shift+Tab to pick the next element, so that I never format by hand.

**Acceptance**
- [ ] `US-020-AC1` — For each of the 8 elements, Enter, Enter on an empty line, Tab, and Shift+Tab produce the element given in the transition table (32 cases, each with an automated test).
- [ ] `US-020-AC2` — Tab never inserts a tab character and never moves focus out of the editor.
- [ ] `US-020-AC3` — Tab on a line with text changes that line's element and keeps its text and cursor position.
- [ ] `US-020-AC4` — The 32 cases pass in Playwright WebKit and Playwright Chromium against the production build.

### US-021 · Choose an element directly
As a writer, I want to click an element name, so that I can fix a line's type.

**Acceptance**
- [ ] `US-021-AC1` — Clicking an element in the element bar sets the current line to that element and returns focus to the editor at the same cursor position.
- [ ] `US-021-AC2` — The element bar always highlights the element of the line holding the cursor.
- [ ] `US-021-AC3` — With a selection across several lines, all selected lines change.
- [ ] `US-021-AC4` — At 1024×640 every element button is reachable without horizontal scrolling of the window.

### US-022 · See what the next key will do
As a writer, I want the status bar to show the next element for each key, so that I learn the flow.

**Acceptance**
- [ ] `US-022-AC1` — With the cursor in Dialog, the status bar reads Enter: Character, Tab: Parenthetical, Shift+Tab: Action.
- [ ] `US-022-AC2` — The hint is correct immediately after the cursor moves to a line of a different element; the test asserts it directly after the selection change, with no wait.

### US-023 · Automatic upper case
As a writer, I want headings, shots, names, and transitions in capitals, so that the script is formatted correctly.

**Acceptance**
- [ ] `US-023-AC1` — Text typed in Scene Heading, Shot, Character, or Transition is stored in upper case in the file.
- [ ] `US-023-AC2` — Changing an Action line "he runs" to Scene Heading stores "HE RUNS".
- [ ] `US-023-AC3` — Changing a Character line "MAYA" to Action keeps "MAYA" and does not lower-case it.
- [ ] `US-023-AC4` — Text read from a file is shown in upper case in these four elements but is not rewritten in the file until that paragraph is edited.

### US-024 · Automatic parenthetical
As a writer, I want `(` in dialogue to start a parenthetical, so that I do not switch elements by hand.

**Acceptance**
- [ ] `US-024-AC1` — Typing `(` as the first character of an empty Dialog line converts the line to Parenthetical containing `()` with the cursor between the brackets.
- [ ] `US-024-AC2` — Typing `(` anywhere else in Dialog inserts a plain `(`.
- [ ] `US-024-AC3` — Backspace on an empty `()` Parenthetical returns the line to an empty Dialog.

### US-026 · Emphasis
As a writer, I want bold, italic, and underline, so that I can stress words.

**Acceptance**
- [ ] `US-026-AC1` — Each applies to the selection from the toolbar and from Ctrl/Cmd+B, I, U.
- [ ] `US-026-AC2` — Saved text uses `**`, `*`, and `_` and reopens with the same emphasis.
- [ ] `US-026-AC3` — Emphasis markers do not count toward characters per line in layout.

### US-027 · Undo and redo
As a writer, I want undo and redo, so that I can reverse mistakes.

**Acceptance**
- [ ] `US-027-AC1` — Undo reverses, in order, typing, element changes, emphasis, and pastes.
- [ ] `US-027-AC2` — Redo restores each undone step.
- [ ] `US-027-AC3` — After undoing an outside change, the next autosave writes the undone version to the file.
- [ ] `US-027-AC4` — Undo reverses a change applied from outside the app as one step.
- [ ] `US-027-AC5` — Undo reverses card moves, beat changes, storyline changes, and summary edits made in the Outline, one step per action.

### US-028 · Copy and paste
As a writer, I want copy and paste to behave predictably, so that I can restructure.

**Acceptance**
- [ ] `US-028-AC1` — Copying a Character and Dialog pair and pasting elsewhere produces a Character and Dialog pair.
- [ ] `US-028-AC2` — Pasting three paragraphs of plain text from another program creates three Action lines.
- [ ] `US-028-AC3` — Pasting into the middle of a line splits it only if the pasted content has more than one paragraph.

## Opening, creating, saving

**Owns:** the start screen, new and open flows, recent files, autosave wiring, the File notes panel
**Depends on:** Fountain reader and writer, sync logic, native file access, platform drivers, notices, log

There is no Save command to remember. One window, one script at a time.

### US-003 · First launch
As a writer, I want a clear starting point, so that I know what to do first.

**Acceptance**
- [ ] `US-003-AC1` — First launch shows a start screen with New script, Open, and an empty recent list.
- [ ] `US-003-AC2` — The app makes no network request before the writer has seen the start screen, other than the update check.
- [ ] `US-003-AC3` — The main window configuration starts windowed, not full screen and not maximised.

### US-010 · Create a script
As a writer, I want to create a new script, so that I can start writing.

**Acceptance**
- [ ] `US-010-AC1` — New script asks for a file name, a folder, and a beat source (Free or Story Spine), then creates the `.fountain` file.
- [ ] `US-010-AC2` — With Free, the new file contains exactly one line, `Title: <file name without extension>`, and no beats. The editor shows one empty Scene Heading, which exists only in the editor until it has text.
- [ ] `US-010-AC3` — With Story Spine, the new file contains the `Title:` line and the seven beats as level-2 sections in order, each with no description and no scenes, and the empty-beat count for the new document is "7 of 7 beats have no scenes yet".
- [ ] `US-010-AC4` — The Script view opens with the cursor in an empty Scene Heading.
- [ ] `US-010-AC5` — If the chosen file name exists, the app shows no prompt of its own; the system dialog's replace confirmation is the only one.
- [ ] `US-010-AC6` — If the folder is not writable, a message names the folder and the operating system's error text, and no script is opened.

### US-011 · Open a script
As a writer, I want to open an existing script, so that I can continue it.

**Acceptance**
- [ ] `US-011-AC1` — Open works from the file dialog, drag-and-drop onto the window, the recent list, and a path handed over by the operating system at launch or while running.
- [ ] `US-011-AC2` — `late-shift.fountain` opens into a document with 6 scenes, 7 beats, 2 storylines, the six title page fields, and the scratchpad text.
- [ ] `US-011-AC3` — Opening a script does not modify the file: its bytes and modification time are unchanged until the writer edits.
- [ ] `US-011-AC4` — A recent-list entry whose file no longer exists shows "File not found" with the path and offers to remove the entry.
- [ ] `US-011-MC1` — Double-clicking a `.fountain` file opens it in the app when the app is the file type's default. Owner checks once per platform. (manual check, see MANUAL.md)
- [ ] `US-011-AC5` — The recent list holds the 10 most recently opened scripts, newest first, and persists across launches.

### US-012 · Open an imperfect file
As an AI-assisted writer, I want a file written by an AI tool to open even if it is not perfect, so that I can fix it by hand.

**Acceptance**
- [ ] `US-012-AC1` — `messy-ai.fountain` opens without an error dialog.
- [ ] `US-012-AC2` — A mixed-case name line and the dialogue under it both open as Action, because Fountain only recognises upper-case names; each such line is listed in "File notes" with its line number.
- [ ] `US-012-AC3` — The dual dialogue and centred lines appear as plain lines, are listed in "File notes", and are written back byte-for-byte when another paragraph is edited.
- [ ] `US-012-AC4` — CRLF line endings are preserved on save.
- [ ] `US-012-AC5` — A file that is not valid UTF-8 opens with a message naming the encoding problem and is opened read-only.
- [ ] `US-012-AC6` — "File notes" opens from a status bar indicator that shows the number of notes; each note shows its line number and reason, and choosing one scrolls to that line. With zero notes the indicator is hidden.

### US-013 · Switch scripts
As a writer, I want to open another script while one is open, so that I can move between projects.

**Acceptance**
- [ ] `US-013-AC1` — Opening a second script first completes any pending save of the first, then replaces it.
- [ ] `US-013-AC2` — No "save changes?" prompt appears.
- [ ] `US-013-AC3` — Opening the script that is already open does nothing except bring the window forward.

### US-070 · Automatic saving
As a writer, I want my work saved without thinking about it, so that I never lose it.

**Acceptance**
- [ ] `US-070-AC1` — A change is written to the file within 1 second of the last keystroke.
- [ ] `US-070-AC2` — During continuous typing, a save still happens at least every 5 seconds.
- [ ] `US-070-AC3` — Ctrl/Cmd+S saves immediately and shows nothing.
- [ ] `US-070-AC4` — There is no "unsaved changes" prompt on close; closing completes the pending save first.

### US-078 · The file goes missing
As a writer, I want to keep my work if the file is moved or deleted, so that an outside mistake does not cost me the script.

**Acceptance**
- [ ] `US-078-AC1` — If the open file is deleted or renamed outside the app, the document stays open and a notice gives the last known path.
- [ ] `US-078-AC2` — "Save a copy as" writes the current document to a new location and continues from there.
- [ ] `US-078-AC3` — If the file reappears at the same path with different content, it is treated as an outside change.
- [ ] `US-078-AC4` — If the file becomes read-only, editing continues and US-071's save-failure behaviour applies.

### US-007 · Sleep, reboot, and crash
As a writer, I want the app to survive my laptop sleeping or crashing, so that I lose nothing.

**Acceptance**
- [ ] `US-007-MC1` — After the computer sleeps and wakes with a script open, typing works and autosave still writes. Owner checks on both platforms before each release. (manual check, see MANUAL.md)
- [ ] `US-007-AC1` — If the file changed on disk while the app could not see events (sleep, missed event), the change is applied when the window next gains focus.
- [ ] `US-007-AC2` — After a forced termination, reopening the script shows every change made more than 2 seconds before termination.
- [ ] `US-007-AC3` — The app registers no autostart or login item; a test asserts the bundle configuration and plugin list contain none.

## Outside changes

**Owns:** applying file changes to the open document, the recovery file, snapshots, the format guide
**Depends on:** Fountain reader and writer, sync logic (`merge3`, stable read, change detection, snapshot policy), native file access, script editor, notices, log

An outside change is applied as paragraph-level edits in one editor transaction, never as a whole-document replace. A snapshot of the previous file content is stored before any outside change is applied.

### US-073 · An AI tool edits the open script
As an AI-assisted writer, I want an outside change to appear in the app by itself, so that I never reload or import.

**Acceptance**
- [ ] `US-073-AC1` — With `late-shift.fountain` open and no pending changes, appending a scene to the file from outside adds the scene to the open document with no prompt. From file event to applied document the pipeline uses at most 300 ms of timers (150 ms settle plus a 50 ms stable re-read), asserted with a fake clock.
- [ ] `US-073-AC2` — The cursor stays in the same element when that element still exists; otherwise it moves to the nearest surviving element above.
- [ ] `US-073-AC3` — The scroll position does not jump when the change is outside the visible area.
- [ ] `US-073-AC4` — The change is one undo step.
- [ ] `US-073-AC5` — The native watcher reports a change when the outside tool writes in place, writes a temporary file and renames it, or deletes and recreates the file. A native integration test covers the three ways and runs on the Linux, macOS, and Windows CI runners.
- [ ] `US-073-AC6` — If a file event is missed, bringing the window to the front applies the change.
- [ ] `US-073-AC7` — The app does not react to its own saves.
- [ ] `US-073-AC8` — A file caught mid-write is never applied: content is applied only when two reads 50 ms apart are byte-identical.
- [ ] `US-073-MC1` — With Claude Code editing the open script, the change appears within 1 second with no click, on the owner's Mac and Windows machine. Owner checks before first public release. (manual check, see MANUAL.md)

### US-074 · The writer edits while an AI tool is working
As an AI-assisted writer, I want to keep typing while an AI tool edits other parts, so that we do not block each other.

**Acceptance**
- [ ] `US-074-AC1` — With an unsaved edit in scene 1, an outside change to scene 5 results in a document and a file containing both.
- [ ] `US-074-AC2` — With an unsaved edit in a paragraph that the outside change also altered, the document shows the outside version, and the writer's version of that paragraph is saved to `<script name>.recovered-<number>.fountain` in the same folder.
- [ ] `US-074-AC3` — A notice names the recovery file, does not take focus, and does not interrupt typing.
- [ ] `US-074-AC4` — No modal dialog appears in either case.

### US-075 · An AI tool edits while the app is closed
As an AI-assisted writer, I want the app to pick up changes made while it was closed, so that the file is the single source of truth.

**Acceptance**
- [ ] `US-075-AC1` — A file changed while the app was closed opens showing the changed content.
- [ ] `US-075-AC2` — No message about the change is shown.

### US-076 · Snapshots
As a writer, I want earlier versions kept, so that I can recover from a bad AI edit.

**Acceptance**
- [ ] `US-076-AC1` — Before any outside change is applied, the previous version is stored as a snapshot.
- [ ] `US-076-AC2` — A snapshot is stored after every 10 minutes in which at least one edit was made.
- [ ] `US-076-AC3` — The 30 most recent snapshots per script are kept; older ones are removed.
- [ ] `US-076-AC4` — "Open snapshots folder" opens the folder for the current script in the system file manager.
- [ ] `US-076-AC5` — Snapshot file names contain the script name and a sequence number, and sort in order of creation.
- [ ] `US-076-AC6` — "10 minutes" is measured with the wall clock at save time against the time of the script's last snapshot; a clock that moved backwards counts as due. Tested with an injected clock.
- [ ] `US-076-AC7` — Each script's snapshots live in a folder named from the script's file name plus a short hash of its full path, so two scripts with the same name do not share a folder.

### US-077 · Format guide for AI tools
As an AI-assisted writer, I want a guide I can give to an AI tool, so that it writes files the app opens cleanly.

**Acceptance**
- [ ] `US-077-AC1` — "Save format guide next to script" writes `PAGE-ONE-FORMAT.md` in the script's folder.
- [ ] `US-077-AC2` — The guide covers every convention in "Data storage and privacy" with a complete example.
- [ ] `US-077-AC3` — A file that follows the guide exactly opens with an empty "File notes" list.
- [ ] `US-077-AC4` — The same guide is in the repository.

## Pages in the editor

**Owns:** page break display in the editor, page counts in the status bar, paper size setting, zoom
**Depends on:** layout engine, derived story data, script editor, settings registry

Page breaks are drawn as editor decorations, not as document content.

### US-042 · Page breaks while typing
As a writer, I want to see page breaks as I write, so that I know my length.

**Acceptance**
- [ ] `US-042-AC1` — After a one-line edit on page 1 of `feature-120.fountain`, repagination completes in under 100 ms in Node on the CI Linux runner. This is a proxy for device speed, not a device measurement.
- [ ] `US-042-AC2` — Page break markers cannot be selected, deleted, or typed into.
- [ ] `US-042-AC3` — The status bar shows current page and total pages.
- [ ] `US-042-MC1` — Typing at a page boundary in `feature-120.fountain` shows the new page break with no visible lag on the owner's Mac and Windows machine. Owner checks before first public release. (manual check, see MANUAL.md)

### US-043 · Paper size
As a writer, I want US Letter or A4, so that the script prints on my paper.

**Acceptance**
- [ ] `US-043-AC1` — Changing paper size changes lines per page and leaves every line break unchanged.
- [ ] `US-043-AC2` — The choice is saved in the script file and restored on open.
- [ ] `US-043-AC3` — A new script uses the default paper size from settings.

### US-030 · Zoom
As a writer, I want to enlarge the page, so that I can read comfortably.

**Acceptance**
- [ ] `US-030-AC1` — Zoom levels 100%, 125%, 150%, 200% scale the page and text.
- [ ] `US-030-AC2` — Zoom never changes line breaks or page breaks.
- [ ] `US-030-AC3` — At 200% and 1024×640 the page scrolls horizontally inside its area and all controls stay reachable.

## Autocomplete, find, navigator

**Owns:** autocomplete lists, find, the scene navigator
**Depends on:** script editor, derived story data

### US-025 · Autocomplete
As a writer, I want names, headings, shots, and transitions suggested, so that I type less and stay consistent.

**Acceptance**
- [ ] `US-025-AC1` — In `late-shift.fountain`, typing `M` on a Character line offers MAYA; Enter accepts it and moves to Dialog.
- [ ] `US-025-AC2` — On an empty Scene Heading, typing `I` offers `INT.` and `INT./EXT.`.
- [ ] `US-025-AC3` — After `INT. `, typing `L` offers LAUNDROMAT; after ` - `, the list offers times of day already used in the script.
- [ ] `US-025-AC4` — Esc closes the list and leaves the typed text.
- [ ] `US-025-AC5` — The list never appears in Action, Dialog, Parenthetical, or Text.
- [ ] `US-025-AC6` — While the writer is mid-word, a partial value is never treated as a known name: typing `MA` then moving to another line does not add a suggestion that was not accepted or completed as a full line.
- [ ] `US-025-AC7` — Fixed transition list: `CUT TO:`, `DISSOLVE TO:`, `SMASH CUT TO:`, `MATCH CUT TO:`, `FADE IN:`, `FADE OUT.`, `FADE TO BLACK.`. Fixed times of day, offered with those already used: `DAY`, `NIGHT`, `MORNING`, `EVENING`, `LATER`, `CONTINUOUS`.

### US-029 · Find
As a writer, I want to find text, so that I can jump to it.

**Acceptance**
- [ ] `US-029-AC1` — Find highlights all matches, shows "n of m", and moves with next and previous.
- [ ] `US-029-AC2` — Search ignores case and ignores emphasis markers.
- [ ] `US-029-AC3` — No match shows "No results" and moves nothing.

### US-031 · Scene navigator
As a writer, I want a list of scenes beside the script, so that I can move around.

**Acceptance**
- [ ] `US-031-AC1` — `late-shift.fountain` shows 6 scenes grouped under their beats, each with its page number; beats with no scenes are listed with "No scenes".
- [ ] `US-031-AC2` — Clicking a scene scrolls the script to its heading and places the cursor there.
- [ ] `US-031-AC3` — The scene containing the cursor is highlighted.
- [ ] `US-031-AC4` — Below a window width of 1100 the navigator collapses to a button; at 1024×640 it opens over the page and closes on selection.
- [ ] `US-031-AC5` — Each beat in the navigator can be collapsed and expanded from its title. A collapsed beat hides its scenes and shows how many it holds ("2 scenes", "No scenes").
- [ ] `US-031-AC6` — Each scene with a summary can be collapsed to its heading line, hiding the summary, and expanded again. Collapsing never moves the cursor.
- [ ] `US-031-AC7` — "Collapse all" collapses every beat and scene summary; "Expand all" opens them all. A collapsed beat that holds the cursor's scene is highlighted. Folding lasts while the script is open, is never saved in the file, and every script opens fully expanded (decided 2026-12-14 for the owner's request; see NOTES.md).

## Outline: beats and cards

**Owns:** the Outline view, beat rows, scene cards, beat templates
**Depends on:** document model, derived story data, script editor (shared document and undo history), views registry

The Outline edits the same document as the Script view through the same undo history. It keeps no copy of scenes.

### US-050 · See the plan
As a writer, I want my beats and scenes on one screen, so that I can judge the whole story.

**Acceptance**
- [ ] `US-050-AC1` — `late-shift.fountain` shows 7 beat rows in order with their scenes as cards to the right.
- [ ] `US-050-AC2` — The header reads "2 of 7 beats have no scenes yet".
- [ ] `US-050-AC3` — Beats 2 and 7 show "No scenes"; beat 1 shows "Done"; the others show "In progress".
- [ ] `US-050-AC4` — At 1024×640 every beat and card is reachable by vertical scrolling with no horizontal scrolling.
- [ ] `US-050-AC5` — Above the beat rows, the left column is headed "Beats" and the right column "Scenes", as small section labels lined up with the columns below.
- [ ] `US-050-AC6` — A beat's description and a scene card's summary show their whole text at any length: the field grows to fit its text instead of clipping it.
- [ ] `US-050-AC7` — The header count is a warning: it shows only while at least one beat has no scenes. When every beat has a scene, the header shows no count (owner decision).

### US-051 · Manage beats
As a writer, I want to add, name, describe, reorder, and delete beats, so that the plan is mine.

**Acceptance**
- [ ] `US-051-AC1` — A new beat can be inserted at any position and is saved as a level-2 section.
- [ ] `US-051-AC2` — Renaming or describing a beat updates the file within the autosave window.
- [ ] `US-051-AC3` — Reordering a beat moves the beat and all its scenes in the script.
- [ ] `US-051-AC4` — Deleting a beat with scenes keeps the scenes; they belong to the beat above, or are Unassigned if none.
- [ ] `US-051-AC5` — Deleting requires no confirmation and is reversible with undo.

### US-052 · Mark a beat done
As a writer, I want to tick a beat as done, so that I know what is finished.

**Acceptance**
- [ ] `US-052-AC1` — Done can be set only on a beat with at least one scene.
- [ ] `US-052-AC2` — Done is saved as `[[beat: done]]` under the beat and restored on open.
- [ ] `US-052-AC3` — When a Done beat has no scenes, it shows "No scenes". The `[[beat: done]]` note is left in the file and takes effect again when the beat has a scene.

### US-053 · Write an empty beat
As a writer, I want to start writing straight from an empty beat, so that planning leads into writing.

**Acceptance**
- [ ] `US-053-AC1` — "Write this beat" on beat 2 of `late-shift.fountain` creates an empty Scene Heading after beat 2's description and before beat 3, switches to Script, and places the cursor in it.
- [ ] `US-053-AC2` — The header count becomes "1 of 7" only once the heading has text; an empty heading does not count as a scene.
- [ ] `US-053-AC3` — Leaving the heading empty and switching away removes it.

### US-054 · Scene summaries
As a writer, I want a one-line summary per scene, so that the outline reads as a story.

**Acceptance**
- [ ] `US-054-AC1` — Editing a card's summary saves it as a synopsis line under the scene heading.
- [ ] `US-054-AC2` — A summary containing a line break is saved as one line with the break replaced by a space.
- [ ] `US-054-AC3` — Clearing a summary removes the synopsis line and the card shows "What happens in this scene?".

### US-056 · Unassigned scenes
As a writer, I want scenes with no beat to be visible, so that nothing hides.

**Acceptance**
- [ ] `US-056-AC1` — Scenes above the first beat appear in an "Unassigned" row at the top.
- [ ] `US-056-AC2` — A script with no beats shows all scenes as Unassigned and offers "Add beats" with Free and Story Spine.
- [ ] `US-056-AC3` — Applying a template to a script that already has scenes adds the beats after the existing content and moves no scene.

## Outline: moves, shape, storylines, acts

**Owns:** moving scenes, the story shape strip, storylines, act breaks
**Depends on:** Outline: beats and cards, derived story data

Storyline colours come from the fixed list in `DESIGN.md`, assigned in order of first appearance in the file.

### US-055 · Move scenes
As a writer, I want to move scenes around, so that I can restructure.

**Acceptance**
- [ ] `US-055-AC1` — Dragging scene 4 above scene 2 moves its heading and everything up to the next heading or section, and renumbers the cards.
- [ ] `US-055-AC2` — Dragging a card into another beat moves the text under that beat.
- [ ] `US-055-AC3` — The card's "Move" menu offers Move up, Move down, and Move to beat, and gives the same results as dragging.
- [ ] `US-055-AC4` — One undo reverses one move.
- [ ] `US-055-AC5` — Text before the first scene heading in a beat stays with the beat and does not move with any scene.

### US-057 · Story shape
As a writer, I want a strip showing scene lengths by beat, so that I can see pacing.

**Acceptance**
- [ ] `US-057-AC1` — Each scene is one block whose width is proportional to its length in eighths of a page, on one scale for the whole strip. A block is never narrower than its scene number needs, so the shortest scenes share that minimum width, and never wider than one line of the strip, so a scene longer than a line is drawn one line wide.
- [ ] `US-057-AC2` — Blocks are grouped by beat; beats with no scenes show a fixed-width dashed gap.
- [ ] `US-057-AC3` — Each block has an accessible name giving scene number, length, and storyline.
- [ ] `US-057-AC4` — Clicking a block scrolls to that scene's card.
- [ ] `US-057-AC5` — When the scenes do not fit on one line, beats flow onto further lines (a beat longer than a line wraps inside itself). At 1024×640 with `feature-120.fountain`, nothing in the strip scrolls sideways, every scene number and beat name is shown whole, and no two overlap.
- [ ] `US-057-AC6` — Neighbouring beats alternate between two backgrounds (the strip's own, and a band in the workspace colour), so the eye can tell them apart; scene colours still mean storyline only. In both themes every storyline colour keeps at least 3:1 and the beat names at least 4.5:1 against the band. (Owner request, 2026-12-14.)

### US-058 · Storylines
As a writer, I want to tag scenes with a storyline, so that I can see where a thread drops out.

**Acceptance**
- [ ] `US-058-AC1` — A storyline can be created, renamed, and deleted.
- [ ] `US-058-AC2` — A scene has zero or one storyline, saved as `[[storyline: Name]]` under its heading.
- [ ] `US-058-AC3` — Renaming a storyline updates every scene that uses it in one undo step.
- [ ] `US-058-AC4` — Deleting a storyline removes the note from its scenes and keeps the scenes.
- [ ] `US-058-AC5` — Colours come from a fixed list in order of first appearance in the file; the first six are distinguishable in light and dark themes at a contrast of at least 3:1 against the card. The storyline name is always shown with the colour.
- [ ] `US-058-AC6` — A storyline name written by an AI tool that the app has not seen before appears in the list on reload.

### US-059 · Act breaks
As a writer, I want optional act breaks, so that I can group beats if my script uses acts.

**Acceptance**
- [ ] `US-059-AC1` — Act breaks are off for a new script, and the Outline shows no act headings.
- [ ] `US-059-AC2` — Turning them on allows inserting a named act break between any two beats, saved as a level-1 section.
- [ ] `US-059-AC3` — Removing an act break keeps every beat and scene.
- [ ] `US-059-AC4` — A file containing level-1 sections opens with act breaks on.
- [ ] `US-059-AC5` — Nothing in the app requires a script to have acts or assumes three.
- [ ] `US-059-AC6` — In the story shape strip, each act break is a thin vertical divider with the act title, just before the first beat of that act; an act with no beat after it is at the end. Dividers wrap with the beats, the title is shown whole, and with no acts the strip shows none. (Owner decision, 2026-12-14: thin divider, not a new line per act.)

### US-113 · Fixed scenes
As a writer, I want to mark a scene as fixed, so that I, and anyone I share the script with, remember it must stay where it is. (Owner request, 2026-12-14.)

**Acceptance**
- [ ] `US-113-AC1` — Each scene card has a "Fix" toggle button. Pressing it marks the scene fixed and the card shows a lock and the word "Fixed"; pressing it again unfixes it. Each press is one undo step.
- [ ] `US-113-AC2` — A fixed scene cannot be dragged, and its Move button is disabled with the reason "Fixed in place". Dropping or moving it by any Outline control changes nothing.
- [ ] `US-113-AC3` — Other scenes may still be moved above or below a fixed scene; it stays in its beat, and its number may change.
- [ ] `US-113-AC4` — A fixed scene is saved as `[[fixed]]` on its own paragraph under the heading, after any summary and storyline paragraphs. A file with it opens with the scene fixed, and editing the heading text keeps it fixed.
- [ ] `US-113-AC5` — The story shape block of a fixed scene says "fixed" in its accessible name.
- [ ] `US-113-AC6` — `get_script_summary` gives each scene `fixed: true` or `false`, and the format guide for AI tools says what `[[fixed]]` means and that a fixed scene is not to be moved. An AI tool may still suggest text changes inside a fixed scene.

## Title page, scratchpad, focus, themes

**Owns:** the Title Page view, the scratchpad panel, focus mode, theme switching
**Depends on:** document model, views registry, settings registry, `window` driver

### US-060 · Title page
As a writer, I want to fill in a title page, so that my script has a proper front page.

**Acceptance**
- [ ] `US-060-AC1` — The six fields save to the Fountain title page keys named in "Data storage and privacy" and restore on open.
- [ ] `US-060-AC2` — The preview updates as the writer types.
- [ ] `US-060-AC3` — Contact accepts several lines.
- [ ] `US-060-AC4` — An empty field is omitted from the file and the preview.
- [ ] `US-060-AC5` — At 1024×640 the form and preview stack vertically and both are reachable by scrolling.

### US-061 · Scratchpad
As a writer, I want a place for loose notes, so that ideas stay with the script.

**Acceptance**
- [ ] `US-061-AC1` — Scratchpad text saves in the trailing `/* page-one` block and restores on open.
- [ ] `US-061-AC2` — The panel collapses, expands, and resizes; its state is remembered in settings.
- [ ] `US-061-AC3` — Scratchpad text containing `*/` is saved with it escaped as `*\/`, the comment block still ends at its own `*/`, and the text reopens unchanged.
- [ ] `US-061-AC4` — Scratchpad text never appears in the PDF.

### US-062 · Enter focus mode
As a writer, I want only the page on screen, so that I can concentrate.

**Acceptance**
- [ ] `US-062-AC1` — The Focus button and the shortcut put the window in full screen showing only the page and the bottom bar.
- [ ] `US-062-AC2` — The top bar, element bar, navigator, scratchpad, and status bar are not visible.
- [ ] `US-062-AC3` — Enter, Tab, Shift+Tab, and autocomplete behave as in the normal view.
- [ ] `US-062-AC4` — The bottom bar hides after 2 seconds of typing and reappears on mouse movement.

### US-063 · Leave focus mode
As a writer, I want an obvious way out of focus mode, so that I am never stuck.

**Acceptance**
- [ ] `US-063-AC1` — Esc, the shortcut, and the "Exit focus" button each return the window to its previous size and position.
- [ ] `US-063-AC2` — Esc closes an open autocomplete list first; a second Esc exits.
- [ ] `US-063-AC3` — Quitting in focus mode and relaunching opens the app in its normal view.
- [ ] `US-063-MC1` — The operating system's own full-screen exit (green button on macOS, F11-style behaviour on Windows) also restores the normal view. Owner checks on both platforms before each release. (manual check, see MANUAL.md)

### US-064 · Themes
As a writer, I want light and dark themes, so that I can write comfortably at any hour.

**Acceptance**
- [ ] `US-064-AC1` — Light, dark, and match-system are available; the choice persists.
- [ ] `US-064-MC1` — With match-system, changing the operating system theme changes the app without a restart. Owner checks on both platforms. (manual check, see MANUAL.md)
- [ ] `US-064-AC2` — In every theme, body text meets a contrast of at least 4.5:1 against its background.
- [ ] `US-064-AC3` — The PDF is always black text on white, whatever the theme.

## Export

**Owns:** PDF creation, plain text export
**Depends on:** layout engine, document model, `fs` and `dialog` drivers, notices

The PDF is drawn from the layout engine's output with pdf-lib and embedded Courier Prime (regular, bold, italic, bold italic). The webview's print function is not used.

### US-080 · Export PDF
As a writer, I want a PDF of my script, so that I can share it.

**Acceptance**
- [ ] `US-080-AC1` — Export asks for a location, defaulting to the script's folder and name with `.pdf`.
- [ ] `US-080-AC2` — For `late-shift.fountain` and `feature-120.fountain`, the PDF has the same page count and the same first line on every page as the editor.
- [ ] `US-080-AC3` — The title page is page one of the PDF when Title is filled in, has no page number, and does not change script page numbering.
- [ ] `US-080-AC4` — Courier Prime is embedded; text is selectable; bold, italic, and underline appear.
- [ ] `US-080-AC5` — PDF export of `late-shift.fountain` runs in Playwright WebKit, Playwright Chromium, and the in-app self-test on the macOS and Windows CI runners; the generated bytes parse as a PDF with the expected page count.
- [ ] `US-080-AC6` — `feature-120.fountain` exports in under 5 seconds in Node on the CI Linux runner. This is a proxy for device speed.
- [ ] `US-080-AC7` — The writer can keep typing during export; the PDF reflects the document as it was when export started.
- [ ] `US-080-AC8` — If the destination cannot be written, a message gives the path and the operating system's error text, and no partial PDF is left behind.
- [ ] `US-080-MC1` — Exporting `feature-120.fountain` takes under 5 seconds and the PDF opens in the system PDF viewer, on the owner's Mac and Windows machine. Owner checks before first public release. (manual check, see MANUAL.md)

### US-081 · Export plain text
As a writer, I want a formatted text file, so that I can paste the script elsewhere.

**Acceptance**
- [ ] `US-081-AC1` — The `.txt` file indents each element with spaces to its column and wraps at its characters per line.
- [ ] `US-081-AC2` — No Fountain markers, notes, beats, or scratchpad text appear.
- [ ] `US-081-AC3` — Line endings follow the platform (CRLF on Windows, LF on macOS).

## Window and keyboard

**Owns:** window size rules, keyboard reachability, the shortcut list
**Depends on:** commands registry, every view

### US-091 · Window sizes
As a writer, I want the app usable on small and large screens, so that it works on any laptop.

**Acceptance**
- [ ] `US-091-AC1` — The window cannot be made smaller than 1024×640.
- [ ] `US-091-AC2` — At 1024×640, 1440×900, and 2560×1440, every control on Script, Outline, and Title Page is reachable, and no text overlaps or is cut off.
- [ ] `US-091-AC3` — At 2560×1440 the page stays centred at its true width and does not stretch.
- [ ] `US-091-AC4` — If the saved window position is on a display that is no longer connected, the window opens on the main display.
- [ ] `US-091-AC5` — The desktop app's styles are the same as the tested browser build's, rule for rule and in the same order, so the Script view's toolbar sits directly under the top bar with no empty band around it (owner report, 2026-12-14).
- [ ] `US-091-AC6` — The view switcher (Script, Outline, Title Page) is centred in the top bar, whether or not the in-window menu is shown (owner report, 2026-12-14).

### US-092 · Keyboard access
As a writer, I want every action reachable by keyboard, so that I can work without a mouse.

**Acceptance**
- [ ] `US-092-AC1` — Every button and menu item can be reached and activated with the keyboard.
- [ ] `US-092-AC2` — Focus is always visible.
- [ ] `US-092-AC3` — A shortcut list is available from the Help menu and matches the actual shortcuts on each platform.
- [ ] `US-092-AC4` — An open in-window menu (File, Edit, View, Help) closes when the writer clicks anywhere outside it, moves keyboard focus out of it, or presses Escape; Escape puts focus back on its menu button. Clicking outside does nothing else: it still reaches what was clicked (owner report, 2026-12-14).

### US-099 · Menus in the macOS menu bar
As a writer on a Mac, I want File, Edit, View, and Help in the Mac menu bar at the top of the screen, like every other Mac app, instead of a second menu inside the window.

Owner decision (2026-12-14, decision card): macOS uses the system menu bar; Windows keeps the in-window menu (US-092-AC4 still applies there).

**Acceptance**
- [ ] `US-099-AC1` — On macOS the system menu bar holds "Page One", File, Edit, View, Window, and Help. File, Edit, View, and Help list the same commands, in the same order, as the in-window menus, built from the commands registry, each with its shortcut (Mod as ⌘). The in-window File/Edit/View/Help buttons are not shown on macOS. On Windows nothing changes.
- [ ] `US-099-AC2` — Choosing a menu item runs its command, the same as the in-window menu. A command that is unavailable at that moment (for example Find with no script open) does nothing.
- [ ] `US-099-AC3` — Edit also holds the Mac's own Cut, Copy, Paste, and Select All. Undo and Redo work in whatever has focus: the script's own undo in the script, and the text field's undo in any other text field (for example a beat title in the Outline). Bold, Italic, and Underline do nothing while another text field has focus. Menu items are not greyed out when unavailable; choosing one then does nothing (US-099-AC2).
- [ ] `US-099-AC4` — "Quit Page One" (⌘Q) in the Page One menu closes the window the same way as the close button, so the open script is saved first. The Page One menu also has About, Hide Page One, Hide Others, and Show All; the Window menu has Minimize, Zoom, Enter Full Screen, and Close Window (⌘W, the same saving path as Quit).
- [ ] `US-099-AC5` — If the system menu cannot be set up, the in-window menu is shown instead and the failure is logged (no script text).
- [ ] `US-099-AC6` — On macOS the window has one top bar: the system title strip is hidden (title bar style Overlay, title hidden) and the window buttons sit at the left of the app's top bar, which leaves room for them and drags the window like a title bar. The top bar shows the open script's name next to the logo, or "Page One" when no script is open (owner report, 2026-12-14: two "Page One" headings).

## AI assistants (MCP)

**Owns:** the `mcpbridge` crate (MCP over stdio, the local channel, tool schemas), the `--mcp` launch mode, the `assistant_*` commands and events, the `assistant` driver, the suggestions store, the AI assistant panel, the `assistant.enabled` setting
**Depends on:** document model, Fountain reader and writer, derived story data, script editor (`applyAsOneStep`, one undo history), outside changes (`applyOutside`), files controller, settings, notices, log, native file access (folders only)

An AI assistant (Claude Desktop, Claude Code, or any Model Context Protocol client) can read the open script and **suggest** edits. Nothing an assistant sends changes the script: every edit is a pending suggestion that the writer accepts or rejects in the app. Exact messages, tool schemas, commands, events, and the suggestion model are in `CONTRACTS.md` section 11.

How it connects: the assistant starts the app's own executable with `--mcp`. That process opens no window; it speaks MCP (JSON-RPC 2.0, one message per line) on its standard input and output, answers `initialize` and `tools/list` itself, and relays each `tools/call` to the running app over a local channel: a Unix domain socket in the app's settings folder on macOS (and Linux, for development), a named pipe restricted to the current user on Windows. There is no TCP port and no network access. The running app validates each call again, hands it to the webview, which answers from the open document. If the app is not running, or the setting is off, tools return a clear error.

Decisions (owner): suggestions only, accepted or rejected by the writer; nothing changes the script without acceptance (changed by the owner's decision after US-107: unless the writer turns on "Let AI write without asking"). Decisions (planning, recorded): the setting is off by default; suggestions live in memory for the open script only and are discarded when another script is opened or the app quits; once the setting is on, any connected assistant can read the whole open script, title page and scratchpad included, with no per-connection or per-request approval, and the setting's description says so plainly (owner); suggestions are kept in memory only, and the panel says so (owner); a suggestion targets a scene or beat by its session id plus a hash of the text the assistant read.

**Threat model.**
- *Other users on the same computer* cannot connect: the socket is in a folder only the user can open (0700) and has mode 0600; the pipe's access list names only the current user, rejects remote clients, and is created as the first instance so a squatter is detected. Both sides also prove knowledge of a random token that only the user can read, replaced each time listening starts, so a client never talks to a squatting server and a server never relays for a client without the token.
- *Other programs of the same user* are inside the trust boundary of the operating system (they can already read and write the script file). The token and the off-by-default setting keep casual or accidental connections out; nothing more is claimed.
- *A prompt-injected or mistaken assistant* can propose harmful edits (deleting a scene's body, inserting text). It cannot apply them: every edit waits for Accept, shows a preview, is one undo step, and goes through the normal save, snapshots included. A body cannot smuggle in headings, beats, acts, a title page, or settings.
- *Resource abuse*: at most 4 connected clients, 20 pending suggestions, 64 KiB of text per suggestion, 256 KiB per request frame, 1 MiB per MCP input line, 5 s per call.
- *File access*: no tool takes or returns a path. The channel carries tool names and validated arguments only; the webview answers from the open document; `fileio` grants are untouched. The `--mcp` process reads only the token file.
- *Leaks into logs*: the log and the `--mcp` process's standard error never contain script text, suggestion text, or notes.

### US-100 · Allow AI assistants
As an AI-assisted writer, I want to decide whether AI assistants can reach Page One, so that nothing talks to the app unless I allow it.

**Acceptance**
- [ ] `US-100-AC1` — The setting "Allow AI assistants" (key `assistant.enabled`, section "AI assistants") is off by default and persists across launches.
- [ ] `US-100-AC2` — While the setting is off, the webview never asks the native side to listen: a launch with it off makes no `setEnabled(true)` call on the assistant driver, turning it on calls `setEnabled(true)` once, and turning it off calls `setEnabled(false)`. Tested with the fake driver.
- [ ] `US-100-AC3` — Natively, before `assistant_set_enabled` turns listening on and after it turns it off, no endpoint exists: the socket file is absent (macOS, Linux) or opening the pipe fails (Windows), and a client's connect fails. A crate test runs on the Linux, macOS, and Windows CI runners.
- [ ] `US-100-AC4` — The AI assistant panel shows the setting as a switch and the connection state: "Off", "Listening", "Listening, <n> connected", or "Not listening: <error text>" when the native side reports an error (for example the endpoint is in use by another Page One).
- [ ] `US-100-AC5` — The panel shows the Claude Desktop configuration as JSON, `{"mcpServers": {"page-one": {"command": <path>, "args": ["--mcp"]}}}`, where `<path>` is exactly the path `assistant.clientConfig()` returns (so it parses as JSON with Windows backslashes escaped), and the Claude Code line `claude mcp add page-one -- "<path>" --mcp`. Each has a Copy button that places exactly that text on the clipboard and shows the notice "Copied"; the text is also shown in a read-only field that can be selected by hand.
- [ ] `US-100-AC6` — `assistant_client_config` returns the running executable's absolute path and the arguments `["--mcp"]`; the crate's builder is tested with a given path on each runner. On Windows the path has no verbatim prefix: a Windows-only test passes `\\?\C:\Users\A B\AppData\Local\Page One\page-one.exe` and gets `C:\Users\A B\AppData\Local\Page One\page-one.exe`, and `\\?\UNC\server\share\page-one.exe` gives `\\server\share\page-one.exe`, in both the returned `command` and the Claude Desktop JSON and Claude Code line built from it.
- [ ] `US-100-AC7` — The setting's description is exactly "When on, any AI assistant you connect can read the whole open script, including the title page and scratchpad, without asking each time. Its edits are suggestions that change nothing until you accept them, unless "Let AI write without asking" is on." (Reworded by owner decision in the `mcp-direct-write` pull request, so it is true with either setting.) It is exported as `ASSISTANT_SETTING_DESCRIPTION` from `src/features/assistant/index.ts`. A test asserts the exact text, and that with the setting on, `read_script` on `late-shift.fountain` returns its title page and its scratchpad text, so the description is true.
- [ ] `US-100-AC8` — The AI assistant panel shows `ASSISTANT_SETTING_DESCRIPTION` as plain text directly under the "Allow AI assistants" switch, whether the switch is on or off, and the switch is described by it (`aria-describedby`).
- [ ] `US-100-MC1` — With the copied configuration in Claude Desktop on the owner's Mac and Windows machine, Claude lists the Page One tools, summarises the open script, and a suggested scene edit appears in the panel and applies on Accept. Owner checks before the feature ships. (manual check, see MANUAL.md)

### US-101 · A local-only channel
As a writer, I want the assistant connection to stay on my computer and in my user account, so that no one else can read or change my script through it.

**Acceptance**
- [ ] `US-101-AC1` — On macOS and Linux the endpoint is the Unix domain socket `mcp/sock` in the app's settings folder; the `mcp` folder is created with mode 0700 before the socket is bound, and the socket has mode 0600. A test asserts both modes.
- [ ] `US-101-AC2` — On Windows the endpoint is the named pipe `\\.\pipe\page-one-mcp-<first 16 hex of SHA-256 of the lower-cased %LOCALAPPDATA%>`, created with first-instance and reject-remote-clients flags and an access list that grants access only to the current user's SID. A Windows-only test reads the pipe's access list back and asserts it.
- [ ] `US-101-AC3` — Nothing in the feature opens a network socket: a test scans `src-tauri/src` and `src-tauri/crates/mcpbridge/src` and fails on `TcpListener`, `TcpStream`, `UdpSocket`, or `ToSocketAddrs`, and asserts `mcpbridge`'s dependencies are exactly those listed in `CONTRACTS.md` section 11.
- [ ] `US-101-AC4` — Each time listening starts, a new token of 32 random bytes is written as 64 hex characters to `mcp-token` in the settings folder (mode 0600 on macOS and Linux). A client whose `hello` proof does not match gets `refused` with `auth_failed`, and the connection closes before any call is relayed (the fake relay records nothing). A client rejects a server whose `welcome` proof does not match and reports `app_unavailable`.
- [ ] `US-101-AC5` — A socket file left by a crash (connect refused) is removed and replaced. When another instance is already listening, starting fails with `in_use`, the error is returned to the webview, and the running instance keeps answering.
- [ ] `US-101-AC6` — Turning listening off, and quitting the app, closes every connection, answers in-flight calls with `disabled`, and removes the socket file and the token file.
- [ ] `US-101-AC7` — At most 4 clients are connected at once; a fifth gets `refused` with `busy`.
- [ ] `US-101-AC8` — A frame from a client longer than 256 KiB gets `too_large`, the connection closes, and nothing is relayed. Arguments are validated by the server against the tool's input schema before relaying, whether or not the client is the `--mcp` process.
- [ ] `US-101-AC9` — No tool result contains the open script's path, folder, or file name: after every read and suggestion tool runs on `late-shift.fountain` opened from a fake path, the serialised results do not contain that path or any segment of it except where the script's own text contains it.

### US-102 · Connect an assistant with `--mcp`
As an AI-assisted writer, I want to add Page One to my assistant with one command, so that I need no extra software.

**Acceptance**
- [ ] `US-102-AC1` — Started with `--mcp`, the executable opens no window and runs the MCP server on standard input and output: one JSON-RPC 2.0 message per line, nothing but protocol messages on standard output, diagnostics on standard error. End of input exits with code 0.
- [ ] `US-102-AC2` — `initialize` answers with the client's `protocolVersion` when it is one of `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`, otherwise `2025-11-25`; `capabilities` `{"tools": {"listChanged": false}}`; `serverInfo.name` `page-one`; and `instructions` stating that edits are suggestions the writer must accept. It works with the app not running.
- [ ] `US-102-AC3` — `tools/list` returns exactly the tools in `CONTRACTS.md` section 11 (nine until US-112 added three), each with its description, `inputSchema`, and `outputSchema`, with the app not running.
- [ ] `US-102-AC4` — With the app not running, or the setting off, every `tools/call` returns within 2 seconds a result with `isError: true` whose text starts `app_unavailable:` and says to open Page One and turn on "Allow AI assistants"; the process keeps running.
- [ ] `US-102-AC5` — Malformed input gets the JSON-RPC errors: not JSON `-32700` (id null), not a request or a batch array `-32600`, unknown method `-32601`, unknown tool name `-32602`; a line over 1 MiB gets `-32600` and is discarded. Notifications get no reply; `ping` returns `{}`.
- [ ] `US-102-AC6` — Arguments that do not match the tool's input schema (wrong type, missing required, over a length limit, extra property) return `isError: true` with text starting `invalid_input:` naming the property, and nothing is sent to the app.
- [ ] `US-102-AC7` — A call the app does not answer within 5,000 ms returns `timeout`. The crate test uses an injected timeout, not a real 5-second wait.
- [ ] `US-102-AC8` — A success returns `structuredContent` equal to the tool's output and the same JSON as one `text` content item. An app error returns `isError: true` with the text `<code>: <message>`.
- [ ] `US-102-AC9` — In the app build job on the macOS and Windows CI runners, the built executable started with `--mcp` (no app running) answers `initialize` and `tools/list` and returns `app_unavailable` for a `tools/call`, through real pipes, and exits 0 at end of input.
- [ ] `US-102-AC10` — `initialize`'s `serverInfo` also carries `title` "Page One" and `icons`: one entry, the app icon `src-tauri/icons/128x128@2x.png` (256×256) byte for byte as a `data:image/png;base64,` URI, with `mimeType` `image/png` and `sizes` `["256x256"]` (MCP 2025-11-25). It is sent for every protocol version. Whether a client shows the icon is up to the client (owner request, 2026-12-14).

### US-103 · The assistant reads the open script
As an AI-assisted writer, I want the assistant to see the same scenes, beats, and numbers I see, so that its suggestions fit the script.

**Acceptance**
- [ ] `US-103-AC1` — `get_script_summary` on `late-shift.fountain` returns the Title from the title page, 6 scenes (id, number, heading, summary, storyline, beat id, page, length, hash), 7 beats (id, number, title, description, status, length, scene ids), the empty-beat label "2 of 7 beats have no scenes yet", page count, word count, and the pending suggestion count. Every number, length, status, and count equals what `src/core/derive` returns for the same document.
- [ ] `US-103-AC2` — `read_scene` by `sceneId` or by `number` returns the scene's Fountain text (`write` of exactly the scene's blocks) and `hash` = `sha256Hex(text)`. An unknown id or number returns `not_found`.
- [ ] `US-103-AC3` — `read_script` returns `write` of the document as it is now, unsaved edits included, and its hash.
- [ ] `US-103-AC4` — `list_suggestions` returns every pending and stale suggestion of the open script with id, kind, status, target ids, and note, in creation order.
- [ ] `US-103-AC5` — With no script open, every tool returns `no_script`.
- [ ] `US-103-AC6` — Read tools change nothing: the document, the file, and the undo depth are the same before and after.

### US-104 · The assistant suggests edits
As an AI-assisted writer, I want the assistant's edits to wait for me, so that nothing changes my script without my say.

**Acceptance**
- [ ] `US-104-AC1` — Each of `suggest_scene_body`, `suggest_new_scene`, `suggest_scene_summary`, `suggest_beat`, and `suggest_scene_heading` creates exactly one pending suggestion with source "AI assistant" and returns `{suggestionId, status: "pending"}`. The document, the file, and the undo depth are unchanged.
- [ ] `US-104-AC2` — Tools that target a scene require `baseHash`; when it differs from the scene's current hash the result is `stale_base` and no suggestion is created.
- [ ] `US-104-AC3` — An unknown `sceneId` or `beatId` returns `not_found` and creates nothing.
- [ ] `US-104-AC4` — A body is read with the Fountain reader; a body that yields a scene heading, a beat, an act, a title page, a scratchpad, or a paper setting returns `invalid_input` and creates nothing. A heading or beat title with a line break returns `invalid_input`. A summary's line breaks become spaces (as US-054-AC2).
- [ ] `US-104-AC5` — With 20 suggestions pending or stale, another returns `limit_reached`. A suggestion whose text fields together exceed 64 KiB of UTF-8 returns `too_large`.
- [ ] `US-104-AC6` — A script shown read-only (opened with an encoding error) returns `read_only` for every suggest tool.
- [ ] `US-104-AC7` — Each new suggestion shows or replaces the notice with key `assistant-suggestions`, "<n> suggestions from AI assistant" (singular for one), with a Review action that opens the panel. The notice does not take focus; typing in the editor continues while it appears.

### US-105 · Review suggestions
As an AI-assisted writer, I want to see each suggestion and accept or reject it, so that I keep control of every word.

**Acceptance**
- [ ] `US-105-AC1` — The AI assistant panel lists each suggestion with "AI assistant" as its source, what it changes ("Replace body of scene 4", "New scene after scene 2", "New scene in beat 3", "Summary of scene 1", "New beat before beat 5", "Heading of scene 6"), the assistant's note, and a preview: a line diff for a body (each line marked with a text prefix `+` or `−`, not colour alone), the before and after text otherwise. All suggestion text is shown as plain text: a body containing `<img src=x onerror=alert(1)>` shows those characters and creates no element.
- [ ] `US-105-AC2` — Accept applies the suggestion as one undo step through the editor; one Undo restores the previous document exactly; the suggestion leaves the list and does not return on Undo.
- [ ] `US-105-AC3` — After Accept, the normal save writes the change (the file contains it after the save debounce, with the fake clock); the feature itself never writes the file.
- [ ] `US-105-AC4` — Reject removes the suggestion and changes nothing else.
- [ ] `US-105-AC5` — Accept all applies the pending suggestions in creation order, each as its own undo step, checking staleness again before each; stale ones are skipped and stay in the list; a notice reads "<a> accepted, <s> stale".
- [ ] `US-105-AC6` — The panel opens from the View menu command "AI assistant" and from the notice's Review action. It is not modal, never takes focus when a suggestion arrives, every control is reachable by keyboard with visible focus, and at 1024×640 every control is reachable without horizontal scrolling.
- [ ] `US-105-AC7` — Opening another script, creating one, or returning to the start screen discards the pending suggestions; `list_suggestions` then returns none.
- [ ] `US-105-AC8` — In Playwright WebKit and Chromium against the production build with fake drivers: a `suggest_scene_body` request on `late-shift.fountain` appears in the panel; Accept changes the scene in the editor; Undo restores it; Reject on a second suggestion leaves the script unchanged.
- [ ] `US-105-AC9` — Under the "SUGGESTIONS" label, the panel always shows the sentence "Suggestions are kept until you quit or open another script.", with or without suggestions, because suggestions are kept only in memory and are dropped on quit, on opening or creating another script, or on returning to the start screen (US-105-AC7).

### US-106 · Stale suggestions
As an AI-assisted writer, I want a suggestion written against older text to be held back, so that it cannot overwrite what I or another tool changed since.

**Acceptance**
- [ ] `US-106-AC1` — A suggestion is stale while its anchor's current hash differs from the hash recorded when it was made, or its anchor no longer exists. Staleness is recomputed on every document change (typing, an outside change, another accepted suggestion, undo); a suggestion whose anchor text is restored (by Undo) is pending again.
- [ ] `US-106-AC2` — A stale suggestion shows "Stale: the script changed here", its Accept is disabled, and Reject works.
- [ ] `US-106-AC3` — Accept checks the anchor hash at the moment of applying; a mismatch applies nothing, even if the panel has not yet re-rendered.

### US-107 · Privacy and the log
As a writer, I want the record of assistant activity to hold no script text, so that the log is safe to share.

**Acceptance**
- [ ] `US-107-AC1` — The log records listening started, stopped, or failed (with error text); each call (tool name and result code); and each suggestion created, accepted, rejected, or skipped as stale (kind only). After a scenario on `late-shift.fountain` that reads the script, suggests a body containing a sentence from the fixture and a note, accepts one and rejects one, no sentence from the fixture, no suggestion text, and no note appears in the log.
- [ ] `US-107-AC2` — The `--mcp` process's standard error holds only error codes, tool names, and counts: after calls whose arguments and results contain script text, captured standard error contains none of that text.
- [ ] `US-107-AC3` — The panel and the notices add no modal surface: no `<dialog>`, `role="dialog"`, `aria-modal`, `alert`, `confirm`, or `prompt` in the new files (the existing scan passes), and accepting or rejecting asks no confirmation.

**Decision (owner, the `mcp-direct-write` pull request):** the assistant may also do the writing. A second setting, "Let AI write without asking", off by default, makes every `suggest_*` tool apply its edit at once through the same path as Accept instead of waiting in the panel. With it off, everything stays a suggestion exactly as US-104 to US-106 say. Three tools are added: `suggest_title_page` (the six title page fields of US-060), `save_script` (Save now), and `new_script` (File > New script…). `save_script` and `new_script` change no text, so they act whatever the second setting says. Every tool still needs "Allow AI assistants". The threat model above changes only while the second setting is on: a prompt-injected or mistaken assistant can then change the script without a preview, limited to the same edits a suggestion can make, each one undo step (title page edits excepted, as in US-060), each listed in the panel and the log, and saved by the normal save with its snapshots.

Decisions (recorded by the build session): a script always has a file (New script asks for the name and folder before it creates anything, US-010), so there is no untitled script for `save_script`; with no script open it returns `no_script`. `new_script` opens the same system dialog as File > New script… and answers at once, without waiting for the writer, because the writer's answer can take longer than `CALL_TIMEOUT_MS`. Title page edits are not undo steps, because the Title Page view's edits are not (US-060); an applied title page edit is undone by editing the Title Page view.

### US-108 · Let AI write without asking
As an AI-assisted writer, I want to let the assistant write straight into the script when I choose, so that I do not have to accept every edit.

**Acceptance**
- [ ] `US-108-AC1` — The setting "Let AI write without asking" (key `assistant.writeWithoutAsking`, section "AI assistants") is off by default and persists across launches.
- [ ] `US-108-AC2` — With it off, every `suggest_*` tool, `suggest_title_page` included, creates a pending suggestion and returns `status: "pending"`, and the document, the file, and the undo depth are unchanged (as US-104-AC1).
- [ ] `US-108-AC3` — With it on, each of `suggest_scene_body`, `suggest_new_scene`, `suggest_scene_summary`, `suggest_beat`, and `suggest_scene_heading` applies its edit at once through the same path as Accept: the document equals what Accept of the same suggestion gives, the undo depth grows by exactly one, one Undo restores the previous document exactly, no suggestion is listed, and the result is `{suggestionId, status: "applied"}`.
- [ ] `US-108-AC4` — With it on, the refusals of US-104 still apply and change nothing: `stale_base` for a `baseHash` that differs, `not_found`, `invalid_input`, `too_large`, and `read_only`, also when the script changes between the call's checks and the edit (the result is then `stale_base`, `not_found`, or `read_only`, never `internal`). `limit_reached` does not apply to an edit that is applied at once, even with 20 suggestions pending.
- [ ] `US-108-AC5` — With it on, the normal save writes an applied edit to the file after the save debounce (fake clock); the feature itself never writes the file.
- [ ] `US-108-AC6` — The AI assistant panel shows the setting as a second switch in the CONNECTION section, under the "Allow AI assistants" description, with the description "When on, edits from a connected AI assistant change the script at once, without waiting for you to accept them. Each edit to the script is one undo step." directly under it (`aria-describedby`). Turning the switch changes the setting.
- [ ] `US-108-AC7` — Each applied edit shows or replaces the notice with key `assistant-applied`, "<n> edits applied by AI assistant" (singular for one), with a Review action that opens the panel, and is listed in the panel under "Applied by AI assistant (n)" by its label ("Replace body of scene 4", …) with the chip "Applied by AI assistant", until another script is opened or the app quits. The notice does not take focus.
- [ ] `US-108-AC8` — The log records each applied edit as `suggestion action=applied kind=<kind>` and the call as `assistant_call tool=<tool> result=ok`. After applying edits with text from the fixture, no script text and no note appears in the log.
- [ ] `US-108-AC9` — Turning the setting on does not apply suggestions already pending; they still wait for Accept.
- [ ] `US-108-AC10` — Both settings are read again after a suggest call's checks, right before the edit is made or the suggestion is created: "Allow AI assistants" turned off meanwhile returns `disabled` and changes nothing; "Let AI write without asking" turned off meanwhile creates a pending suggestion instead (decision: the stricter setting wins, nothing is refused that would have been allowed as a suggestion).

### US-109 · The assistant writes the title page
As an AI-assisted writer, I want the assistant to fill in the title page, so that a new script gets its front page.

**Acceptance**
- [ ] `US-109-AC1` — `suggest_title_page` takes the six fields of US-060 as optional properties `title`, `credit` (Byline), `author`, `source` (Based on), `copyright`, and `contact`, at least one of them, each at most 500 characters; every field but `contact` is one line. An empty value clears the field. With none given, a line break in a one-line field, or an unknown property, the result is `invalid_input` and nothing is created.
- [ ] `US-109-AC2` — With "Let AI write without asking" off it creates one pending suggestion of kind `title_page`, labelled "Title page", whose preview lists the changed fields as "<label>: <value>" lines before and after. Accept sets exactly the given fields as the Title Page view does (an empty value removes the key, US-060-AC4; other fields and the script's lines are unchanged), and the normal save writes them to the file.
- [ ] `US-109-AC3` — With the setting on, the fields are set at once, as Accept would, and the result is `{suggestionId, status: "applied"}`.
- [ ] `US-109-AC4` — A pending title page suggestion is stale while the title page differs from when it was made; Accept then applies nothing. Undo history is unchanged by a title page edit, as for edits in the Title Page view.
- [ ] `US-109-AC5` — With no script open the result is `no_script`; with the script read-only it is `read_only`.
- [ ] `US-109-AC6` — With the Title Page view open, a title page edit applied at once or accepted shows in its fields at once, and the writer's next keystroke in any field keeps the assistant's values.

### US-110 · The assistant saves the script
As an AI-assisted writer, I want the assistant to save the script, so that its work is on disk when it says it is done.

**Acceptance**
- [ ] `US-110-AC1` — `save_script` (no arguments) does what Save now (Mod+S) does: the pending save completes at once, without waiting for the save debounce, and the file then holds the document as it is now. The result is `{status: "saved"}`. It works whether "Let AI write without asking" is on or off.
- [ ] `US-110-AC2` — With no script open the result is `no_script`; with the script read-only it is `read_only`; nothing is written.
- [ ] `US-110-AC3` — When the save fails, the result is `internal` with a message that names no path, and the app shows its usual save-failure notice (US-071-AC3).

### US-111 · The assistant starts a new script
As an AI-assisted writer, I want the assistant to start a new script, so that it can begin a project for me.

**Acceptance**
- [ ] `US-111-AC1` — `new_script` takes an optional `beats`, the id of a beat template (`free`, the default, or `story-spine`), and starts what File > New script… starts once the beat source is chosen: the system dialog asks the writer for the file name and folder. The result `{status: "waiting_for_writer"}` comes back without waiting for the dialog. When the writer chooses a name, the script is created and opened exactly as US-010 says, in the Script view; when the writer cancels, nothing is created.
- [ ] `US-111-AC2` — The open script's pending save completes first, exactly as when the writer chooses New script; pending suggestions are discarded once the new script opens (US-105-AC7).
- [ ] `US-111-AC3` — It works with or without a script open and whether "Let AI write without asking" is on or off. An unknown template id is `invalid_input`; a call while a New script dialog is still open, the writer's own (File > New script…) or an earlier call's, is `busy` and opens no second dialog.

### US-112 · The writing tools in the MCP server
As an AI-assisted writer, I want my assistant to see the new tools and their rules, so that it uses them correctly.

**Acceptance**
- [ ] `US-112-AC1` — `tools/list` returns the twelve tools of `CONTRACTS.md` section 11.6 in its order, the nine of US-102-AC3 then `suggest_title_page`, `save_script`, and `new_script`, each with its description, `inputSchema`, and `outputSchema`; the suggest tools' output `status` is `pending` or `applied`, and their descriptions say an edit is applied at once only when the writer turned on "Let AI write without asking".
- [ ] `US-112-AC2` — The server validates the new tools' arguments before relaying: `suggest_title_page` with no field, a field over 500 characters, a line break in a one-line field, or an extra property; `save_script` with any property; `new_script` with a `beats` that is not an id; each returns `invalid_input` naming the property, and nothing is sent to the app.
- [ ] `US-112-AC3` — The `initialize` instructions say that suggestions wait for the writer unless the writer turned on "Let AI write without asking", and name `save_script` and `new_script`.
