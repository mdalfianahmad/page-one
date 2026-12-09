> **This file is background for people. No coding session reads it.** The build follows `PRD.md`, which supersedes this document wherever they differ. Changes made after this was written:
> - Mac builds are for Apple silicon only. There is no Intel or universal build.
> - Windows is built and tested by CI and hand-checked by the owner on his own Windows machine.
> - Coding sessions run in the cloud, so anything about "the packaged app" is proven by an in-app self-test in CI plus the owner's manual checks.
> - A scene's summary and storyline marker are separate paragraphs after the heading (blank line between), as standard Fountain requires. The example below shows them without blank lines; `PRD.md` is right.
> - A new script's file contains a `Title:` line. A Done beat that loses its scenes keeps its marker in the file.
> - Stories US-093 to US-098 were added (log, notices, self-test, derived data, sync logic, Fountain reading). Criterion IDs exist only in `PRD.md`.

# Page One: Product Requirements Document

## Product overview

### Document details

- Document: Page One PRD
- Version: 0.2, draft for review
- Changes since 0.1: automatic update moved into version 1 (FR-092, FR-093, US-004, US-006, US-008, US-009, distribution, limitations, phases).
- Date: 9 December 2026
- Status: first draft. Expect at least one review round before build prep. Items marked "unverified" must be checked on a real device before they are relied on.
- Design reference: the "Page One — UI" canvas, Modern page (Script, Outline, Title Page, Focus mode, light and dark, app icon).

### Product summary

This project is a desktop screenwriting app for macOS and Windows. It brings back the writing workflow of the discontinued Celtx desktop app (version 2.9.7): the writer never formats by hand. Tab and Enter move between script elements, and the app lays the script out in standard screenplay format. The interface is new and modern. The planning side is new too: an Outline view built on beats, with scenes grouped under each beat.

The script is stored as one plain-text Fountain file. This is deliberate. An AI coding tool such as Claude Code or Codex can read and write the same file on disk while the app has it open. The app saves automatically and reloads automatically, so the writer moves between AI editing and manual editing without importing, exporting, or clicking anything.

What this tool does not promise, stated up front:

- Page counts follow standard screenplay format and are identical on macOS and Windows. They are not guaranteed to match Final Draft or any other app page for page.
- Version 1 installers are unsigned. macOS and Windows will warn on first launch, and the writer must follow a documented unblock step once per machine.
- The app updates itself. Whether a self-installed update of an unsigned app launches without a fresh operating system warning is unverified on both platforms. It is tested in the first build phase. If it cannot work unsigned on a platform, that platform falls back to a notice with a download link until installers are signed.
- AI and manual editing are seamless in the normal case. If the writer and an AI tool change the same paragraph within about one second of each other, one version wins and the other is kept in a recovery file. Nothing is silently lost, but that one case is not invisible.
- The file is valid Fountain, and other Fountain apps can open it. Features that Fountain has no concept for (beat status, storylines, the Shot and Text elements, the scratchpad) are stored as Fountain notes and a trailing comment block. Other apps will ignore or show those as notes; they will not understand them.

## Goals

### Business goals

- Ship a free, open-source, public release on GitHub for macOS and Windows.
- Keep running costs at zero for version 1: public repository, free CI, no signing certificates, no servers. Updates are served from GitHub Releases.
- Build a base that later releases extend without rework: more script types, `.celtx` and `.fdx` import, signed installers.

### User goals

- Write a properly formatted film script without touching the mouse for formatting.
- Plan the story with beats, and see at a glance which beats have no scenes yet.
- Hand the script to an AI tool and take it back, with no import, export, or save step.
- Never lose work to a crash, a closed lid, or an AI tool overwriting the file.
- Stay on the latest version without downloading installers by hand, and without being interrupted while writing.
- Write with nothing on screen but the page when wanted.
- Export a PDF whose page breaks match what the editor showed.

### Non-goals

- Production tools from old Celtx: breakdown, catalog, schedule, calendar, storyboard, shot lists, call sheets, reports.
- Script types other than film (stageplay, AV, audio play, comic book, novel) in version 1. The design must allow them later.
- Opening or saving `.celtx` and `.fdx` files in version 1.
- Dual dialogue, scene numbering, revision marks and colours, locked pages in version 1.
- Real-time collaboration, cloud sync, accounts, or any server.
- A built-in AI assistant. The app works with external AI tools through the file; it does not call any AI service itself.
- Matching another app's pagination exactly.
- Mobile, Linux, or web versions in version 1.
- Languages other than English for the interface, and right-to-left script text, in version 1.
- Defending against a hostile program on the same computer editing the file. The file is ordinary user data.

## User personas

### Key user types

- The writer: writes scripts by hand in the app.
- The AI-assisted writer: the same person, working alongside an AI coding tool that edits the script file directly.
- The AI tool: not a person. An external program (Claude Code, Codex, or any text editor) that reads and writes the script file on disk. It never talks to the app.

### Basic persona details

- **The writer.** Writes short films, features, or series episodes. Knows screenplay format but does not want to manage margins. May have used old Celtx or Final Draft. Works on one laptop, often offline. Wants the tool to stay out of the way.
- **The AI-assisted writer.** Comfortable running an AI tool in a terminal next to the app. Typical loop: asks the AI to draft or restructure scenes, reads the result in the app, fixes it by hand, asks the AI to continue. Expects both sides to see the latest text at all times.
- **The AI tool.** Follows a written format guide. May write imperfect Fountain. May rewrite the whole file or a few lines. May write while the app is open or closed.

### Role-based access

There are no accounts, logins, or roles. Anyone who can open the file can edit it.

There is one internal boundary, documented here because it shapes the build:

- The interface runs in the system webview and has no direct file access.
- A small native core (Rust, via Tauri) performs all file reads, writes, and file watching, and downloads, verifies, and installs updates.
- The native core may touch only: script files the writer opened or created through a system dialog, drag-and-drop, file association, or the recent-files list; the app's own settings folder; the app's own snapshots folder.
- The app makes no network requests except to GitHub's release hosts, to check for and download updates. The writer can turn this off.

## Functional requirements

Priorities: P0 is required for version 1. P1 is wanted for version 1 and may slip to 1.1. P2 is a later release.

### Script editor

- FR-001 (P0): Eight film elements: Scene Heading, Action, Character, Dialog, Parenthetical, Transition, Shot, Text.
- FR-002 (P0): Element transitions on Enter, Enter on an empty line, Tab, and Shift+Tab follow the table below. The table is data, not code, so other script types can be added as new tables.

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

- FR-003 (P0): Tab and Shift+Tab change the element of the current line when the line has text, and never insert a tab character. Enter creates a new line of the target element. Enter on an empty line converts that line to the target element.
- FR-004 (P0): A new script starts with one empty Scene Heading.
- FR-005 (P0): An element bar shows all eight elements, highlights the current one, and sets the current line's element on click.
- FR-006 (P0): The status bar shows what Enter, Tab, and Shift+Tab will do from the current element.
- FR-007 (P0): Scene Heading, Shot, Character, and Transition text is stored and shown in upper case. Transition is right-aligned.
- FR-008 (P0): Typing `(` as the first character of an empty Dialog line converts it to a Parenthetical containing `()` with the cursor between the brackets.
- FR-009 (P0): Autocomplete for Character (names already used in the script), Scene Heading (prefixes `INT.`, `EXT.`, `INT./EXT.`; locations and times of day already used), Shot (shots already used), and Transition (a fixed list plus those already used). Enter or Tab accepts; Esc dismisses; typing continues to filter.
- FR-010 (P0): Bold, italic, and underline on any selection.
- FR-011 (P0): Undo and redo across all script and outline changes, including changes that arrived from outside the app.
- FR-012 (P0): Cut, copy, paste. Paste from inside the app keeps element types. Paste of outside text creates Action lines, one per paragraph.
- FR-013 (P0): Find in script, with next and previous.
- FR-014 (P1): Replace and replace all.
- FR-015 (P0): Zoom at 100%, 125%, 150%, and 200%.
- FR-016 (P1): Spellcheck using the system webview's spellchecker, English.
- FR-017 (P1): Paste of outside text that parses as Fountain creates the matching elements.

### Page layout and pagination

- FR-020 (P0): Layout is computed by one engine from character counts. Font is Courier Prime 12pt: 10 characters per inch, 6 lines per inch.
- FR-021 (P0): Element columns, measured from the left edge of the page:

| Element | Left margin | Characters per line |
|---|---|---|
| Scene Heading, Action, Shot, Text | 1.5 in | 60 |
| Character | 3.5 in | 40 |
| Dialog | 2.5 in | 35 |
| Parenthetical | 3.0 in | 30 |
| Transition | 1.5 in, right-aligned in the column | 60 |

- FR-022 (P0): Paper sizes US Letter and A4. Line breaks are identical on both because column widths are fixed in characters. Body lines per page: 52 on US Letter, 56 on A4.
- FR-023 (P0): Blank lines: one before every element, except none between Character, Parenthetical, and Dialog within a speech.
- FR-024 (P0): Page break rules:
  - A Scene Heading or Shot is never the last element on a page.
  - A Character line is never separated from the first line that follows it.
  - A Parenthetical is never the last line on a page.
  - Dialog splits across pages only if at least two lines stay and at least two lines move. A split adds `(MORE)` under the last line and repeats the character name with ` (CONT'D)` at the top of the next page.
  - Action and Text split only if at least two lines stay and at least two lines move. Otherwise the whole element moves.
- FR-025 (P0): Page numbers at top right as `2.`, `3.` and so on. Page 1 is not numbered.
- FR-026 (P0): The editor shows page breaks and page numbers at the positions the engine computes, updated as the writer types.
- FR-027 (P0): The same script produces the same lines and pages on every supported platform.

### Outline

- FR-030 (P0): A beat is a named section of the script with an optional one-sentence description. Every scene belongs to the beat above it. Scenes above the first beat are Unassigned.
- FR-031 (P0): Beat status: No scenes (automatic), In progress (automatic when it has at least one scene), Done (set and cleared by the writer; only available when the beat has at least one scene).
- FR-032 (P0): New script offers a beat source: Free (no beats) or a template. Version 1 ships one template, the seven-step Story Spine: Once upon a time; Every day; Until one day; Because of that; Because of that; Until finally; And ever since then. Templates are data files.
- FR-033 (P0): Add, rename, describe, reorder, and delete beats. Deleting a beat never deletes scenes; its scenes join the beat above, or become Unassigned.
- FR-034 (P0): One card per scene showing scene number in order, heading, summary, storyline, and length in pages (eighths).
- FR-035 (P0): Edit a scene's summary on its card. A scene with no summary shows the prompt "What happens in this scene?".
- FR-036 (P0): Move a scene within a beat or to another beat, by drag and by a keyboard-reachable "Move" menu. Moving a card moves the scene's text in the script.
- FR-037 (P0): "Write this beat" on an empty beat creates an empty Scene Heading at the end of that beat, switches to the Script view, and places the cursor there.
- FR-038 (P0): A header count of beats with no scenes, for example "2 of 7 beats have no scenes yet".
- FR-039 (P0): Story shape strip: one block per scene, width proportional to length, grouped by beat, coloured by storyline. Beats with no scenes show as dashed gaps. Clicking a block scrolls to that card.
- FR-040 (P0): Storylines: create, rename, delete. Assign at most one storyline to a scene. Colours are assigned automatically from a fixed list in order of first appearance. Each colour is paired with a text label wherever it appears.
- FR-041 (P0): Act breaks, off by default. When on, the writer can insert, rename, and remove an act break between any two beats. Acts group beats and are never required.
- FR-042 (P0): The Script view's scene navigator lists scenes grouped under their beat, with page numbers, and highlights the scene containing the cursor. Clicking a scene scrolls the script to it.

### Title page, scratchpad, focus mode, themes

- FR-050 (P0): Title page fields: Title, Byline, Author, Based on, Copyright, Contact (multi-line). A live preview shows the page.
- FR-051 (P0): Scratchpad: a plain-text panel docked below the page, collapsible and resizable, saved with the script.
- FR-052 (P0): Focus mode: the window goes full screen and shows only the page. Toggle with the Focus button and Ctrl+Shift+F (Windows) or Cmd+Shift+F (macOS). Esc exits. A small bar at the bottom shows the current element, page number, and "Esc Exit focus"; it hides after 2 seconds of typing and returns on mouse movement.
- FR-053 (P0): The app never starts in focus mode.
- FR-054 (P0): Light and dark themes, plus "match system". In dark mode the page is dark too.

### Files, saving, and working with AI tools

- FR-060 (P0): The script file is a UTF-8 Fountain file with the extension `.fountain`. See "Data storage and privacy" for the exact conventions.
- FR-061 (P0): Creating a script asks for a name and location first. From then on there is no Save command to remember: every change is saved automatically within 1 second of the writer pausing.
- FR-062 (P0): Saves are atomic. The file on disk is always a complete earlier version or a complete new version, never a mix.
- FR-063 (P0): The app watches the open file. When the file changes on disk and the app has no unsaved changes, the app applies the change to the open document within 1 second, with no prompt, as one undoable step, keeping the cursor on the same element when that element still exists.
- FR-064 (P0): When the file changes on disk while the app holds unsaved changes, the app merges by paragraph against the last version both sides shared. Changes to different paragraphs are both kept. If both sides changed the same paragraph, the on-disk version is used in the document and the writer's version of that paragraph is written to a recovery file next to the script. A notice that does not block typing names the recovery file.
- FR-065 (P0): The app does not rewrite a file it has opened until the writer changes something. Paragraphs the writer has not edited are written back exactly as they were read.
- FR-066 (P0): Any text file opens. Lines the app cannot classify become Action. Fountain features the app does not support in version 1 (dual dialogue, lyrics, centred text, forced page breaks, scene numbers) are shown as plain lines, flagged in a "File notes" list, and written back unchanged.
- FR-067 (P0): Before applying any outside change, the app stores a snapshot of the previous version in its snapshots folder. It also stores a snapshot every 10 minutes of active editing. The 30 most recent snapshots per script are kept. A menu command opens the snapshots folder.
- FR-068 (P1): A "Restore earlier version" list inside the app.
- FR-069 (P0): A format guide for AI tools ships inside the app and in the repository. A menu command saves a copy next to the current script as `PAGE-ONE-FORMAT.md`.
- FR-070 (P0): Open by file dialog, drag-and-drop onto the window, recent files list, and double-click of a `.fountain` file (file association offered at install, never forced).
- FR-071 (P0): One window, one script at a time. Opening another script closes the current one, which is already saved.
- FR-072 (P2): Several windows, one per script.
- FR-073 (P0): If the open file is deleted, moved, or becomes unreadable, the app keeps the document open, says what happened, and offers "Save a copy as".

### Export

- FR-080 (P0): Export PDF: optional title page, then the script, with the same lines, page breaks, `(MORE)` and `(CONT'D)` as the editor. Fonts are embedded.
- FR-081 (P1): Export formatted plain text (`.txt`) with element columns as space indentation.
- FR-082 (P2): Print from the app. Version 1 prints via the exported PDF.

### Platform

- FR-090 (P0): Installers for macOS (universal `.dmg`) and Windows (x64 `.exe`), published on GitHub Releases.
- FR-091 (P0): First-launch unblock instructions for unsigned builds, in the README and on the release page.
- FR-092 (P0): Automatic update. The app checks for a newer release at launch and every 24 hours while open, downloads it in the background, verifies its signature, and installs it when the writer quits. A quiet "Update ready" notice offers "Restart now". The app never restarts or closes by itself while a script is open.
- FR-093 (P0): A setting turns automatic updates off. When off, a "Check for updates" menu command runs the same check on demand. A failed check or download never blocks writing and never shows a modal dialog.
- FR-096 (P0): Fallback per platform. If a self-installed update cannot launch cleanly on a platform while builds are unsigned, that platform shows a notice with a link to the release page and does not attempt to install.
- FR-094 (P2): Signed and notarised installers.
- FR-095 (P0): Settings (theme, default paper size, zoom, recent files, window size) persist across launches and updates.

## User experience

### Entry points

- Download an installer from the GitHub Releases page.
- Launch the app: a start screen offers New script, Open, and recent files.
- Double-click a `.fountain` file, or drag one onto the window.
- An AI tool creates a `.fountain` file; the writer opens it like any other.

### Core experience

- **Start.** New script asks for a name, a folder, and a beat source (Free or Story Spine). The Script view opens with the cursor in an empty Scene Heading.
- **Write.** The writer types a heading, presses Enter, types action, presses Tab, types a name (autocomplete offers known characters), presses Enter, types dialogue. The status bar always shows what the next key will do. Page breaks appear as the script grows.
- **Plan.** The Outline view shows beats as rows. Empty beats invite "Write this beat". Scene cards carry a one-line summary. The count at the top says how many beats still have nothing written.
- **Hand over to AI and back.** The writer asks an AI tool, in a terminal, to work on the file. The page updates on its own a moment after the tool writes. The writer carries on typing. Undo steps back through the AI's change like any other.
- **Finish.** Fill in the title page. Export PDF.

### Advanced features

- Storylines, to see where a thread drops out.
- Act breaks, for writers who group beats into acts.
- Focus mode, for long writing sessions.
- Snapshots folder, to recover any earlier version.
- The format guide file, to make an AI tool write files the app opens cleanly.

### UI/UX highlights

- One accent colour (orange). The script page is the brightest surface in light mode and the calmest in dark mode; everything else recedes.
- View switcher in the top bar: Script, Outline, Title Page.
- Element bar as a row of buttons, not a dropdown.
- Scratchpad below the page, as in old Celtx.
- Interface font Inter; script font Courier Prime. Both are bundled, so the app works offline.
- No Save button, no import step, no reload button.
- Colour is never the only signal: storylines carry a name, statuses carry a word.

## Narrative

Maya is rewriting a short film at her kitchen table. She opens her script and types a scene heading, presses Enter, and the action line is already indented where it should be; Tab takes her to a character name and the app offers the names she has used before. In the Outline she sees that two of her seven beats still have no scenes, so she writes a sentence for each and clicks "Write this beat" on the first. Stuck on the second, she asks Claude Code in a terminal to draft three scenes for it. A second later the scenes appear on her page; she did not press anything. She reads them, deletes one, fixes a line of dialogue by hand, and asks the AI to tighten the ending. When the draft holds together she switches to focus mode and reads it top to bottom with nothing else on screen, then exports a PDF whose pages break exactly where the editor showed.

## Success metrics

### User-centric metrics

- A writer can produce a formatted one-page scene using only the keyboard after reading a 10-line quick-start. Target: 3 of 3 first-time testers succeed without help.
- AI round trip: an AI tool's edit appears in the open app within 1 second, with no click. Target: 100% of runs in the test set.
- Zero reports of lost work in the first 3 months after release.
- Number of outside users who finish a script of 10 pages or more in the first 3 months: target TBD after release.

### Business metrics

- Running cost of version 1: $0 per month.
- Public release shipped on both platforms from one tagged commit.
- GitHub stars, downloads, and issues are observed, with no target for version 1.

### Technical metrics

- Pagination determinism: the fixture scripts produce byte-identical layout output (lines and page breaks) on macOS and Windows. Target: 100%.
- PDF fidelity: page count and first line of every page match the editor for every fixture. Target: 100%.
- Round-trip fidelity: open then save with one edit changes only the edited paragraph's bytes. Target: 100% of fixtures.
- Save safety: in a kill test of 200 forced terminations during saving, the file is always a complete version. Target: 200 of 200.
- Typing latency on a 120-page script: under 50 ms at the 95th percentile on the reference machines.
- Automated test coverage of the layout engine, the Fountain reader and writer, the merge logic, and the transition table: every requirement in those areas has at least one failing-first test, including edge cases.

## Technical considerations

### Integration points

- **Tauri 2** shell: window, full screen, menus, dialogs, file association, file reads and writes, file watching.
- **System webview** for the interface: WKWebView on macOS, WebView2 on Windows.
- **React and TypeScript** for the interface.
- **ProseMirror** for the editor. Each script element is a block node type; the transition table drives key handling.
- **Layout engine**: plain TypeScript with no browser dependency. Input: the document. Output: lines and pages. Used by the editor (page break markers), the PDF export, and the plain text export.
- **Fountain reader and writer**: plain TypeScript, no browser dependency.
- **pdf-lib with fontkit** for PDF creation, running in the webview, using the layout engine's output and embedded Courier Prime (regular, bold, italic, bold italic).
- **External AI tools**: no integration code. The contract is the file plus the format guide.
- **Tauri updater plugin** with the process plugin, for automatic updates. It reads a static `latest.json` file attached to the latest GitHub Release, over HTTPS.
- **GitHub Releases** hosts the installers, the update packages, their signature files, and `latest.json`.

### Data storage and privacy

- Scripts are ordinary files wherever the writer puts them. The app holds no copy except snapshots.
- Settings: one JSON file in the app's per-user configuration folder.
- Snapshots: plain `.fountain` files in the app's per-user data folder, grouped by script.
- No telemetry, no analytics, no account, no cloud. The only network requests are the update check and update download, which send nothing about the user or the script. Both can be turned off.
- File encoding UTF-8. Existing line endings (LF or CRLF) are preserved. New files use LF.

File conventions. Everything below is valid Fountain.

- Title page: standard keys `Title`, `Credit` (Byline), `Author`, `Source` (Based on), `Copyright`, `Contact`.
- Act break: a level-1 section, `# Act title`.
- Beat: a level-2 section, `## Beat name`, optionally followed by a synopsis line `= description`, optionally followed by the note `[[beat: done]]`.
- Scene: a scene heading, optionally followed by a synopsis line `= summary` and the note `[[storyline: Name]]`.
- Shot: an upper-case action line ending with the note `[[shot]]`.
- Text: an action line ending with the note `[[text]]`.
- Bold, italic, underline: Fountain emphasis (`**bold**`, `*italic*`, `_underline_`).
- The writer forces an element with Fountain's own markers (`.` scene heading, `!` action, `@` character, `>` transition) only where plain text would be read as a different element.
- Paper size and scratchpad: one comment block at the very end of the file, which every Fountain app ignores.

```
Title: The Late Shift
Credit: Written by
Author: [YOUR NAME]

## Until one day
= Dev arrives with a bag he should not have.

INT. LAUNDROMAT - NIGHT
= Maya waits. Dev turns up late.
[[storyline: The bag]]

Rows of machines hum.

DEV
You said eleven.

MAYA
(not looking up)
I said eleven-ish.

/* page-one
paper: letter
scratchpad:
What's in the bag? Decide before scene 4.
*/
```

### Scalability and performance

- Reference script: 120 pages, about 25,000 words.
- Reference machines: a 2020 MacBook Air (M1, 8 GB) and a Windows 10 laptop with a 4-core 2018-class Intel i5 and 8 GB.
- Open the reference script: under 1 second to first editable page.
- Typing latency: under 50 ms at the 95th percentile.
- Repagination after an edit: incremental from the edited element onward; visible result within 100 ms.
- Applying an outside change: within 1 second of the file changing on disk.
- PDF export of the reference script: under 5 seconds.
- Supported script size: up to 300 pages. Beyond that the app must still open and save correctly, with no performance target.

### Potential challenges

- **Fountain is inferred, not tagged.** A line's type depends on its neighbours and capitalisation. The writer must emit text that reads back as the same elements. Every element type needs round-trip tests, including awkward cases: a Character name that is not upper case, a Scene Heading without `INT.` or `EXT.`, an upper-case Action line, a Transition that does not end in `TO:`.
- **Keeping the cursor steady when the file changes underneath.** The outside change must be applied as a set of paragraph-level edits, not a full document replace, or the cursor, scroll position, and undo history are lost.
- **Recognising the app's own saves.** The file watcher fires for the app's own writes. The app compares content, not timestamps, to ignore them.
- **File watching reliability.** Editors and AI tools save in different ways (write in place, write-then-rename, delete-then-create). Network drives and cloud-sync folders may delay or drop events. The app also re-checks the file when its window gains focus.
- **Pagination inside an editor.** Page break markers must not disturb typing or selection. They are drawn as decorations, not as document content.
- **Two webview engines.** Text input, selection, composition (IME), and spellcheck behave differently on WebKit and Chromium. Editor behaviour needs tests on both.
- **Drag-and-drop that moves script text.** Reordering cards rewrites the document. Every drag needs a keyboard equivalent and an undo test.

### Rejected alternatives

- **A private file format (JSON or a database) with Fountain import and export.** Simpler to build and lossless. Rejected because the AI hand-over becomes a one-way import, which breaks the requirement that switching between AI and manual editing needs no extra step.
- **Letting the webview paginate or print to PDF.** Rejected because macOS and Windows use different engines and would break pages differently, and because print-to-PDF from a Tauri webview is not a dependable cross-platform path.
- **Creating the PDF in Rust.** Viable. Rejected for version 1 because the layout engine is TypeScript and its output is already in the webview; a second language on the critical path adds a boundary with no benefit.
- **Porting the Celtx source.** Rejected. It depends on the XULRunner platform, which no longer exists. Behaviour and numbers are taken from the source; no code is copied, so its MPL licence does not attach to this project.
- **Stable hidden IDs on every scene.** Rejected. Beat membership is positional in the file (a scene belongs to the section above it), which is simpler for AI tools to write and cannot fall out of sync.
- **Electron.** Rejected for installer size and memory use. Tauri's cost is two webview engines to test, which the deterministic layout engine is designed to absorb.
- **Asking the writer which version to keep when the file changes.** Rejected because it puts a click in the AI hand-over.

### Target environments and runtime baseline

- macOS 12 (Monterey) or later, Apple silicon and Intel, one universal build. Webview: the system WKWebView for that macOS version.
- Windows 10 version 21H2 or later, and Windows 11, x64. Webview: WebView2 (evergreen, Chromium-based). The installer ensures WebView2 is present; on a Windows 10 machine without it, that step needs an internet connection.
- Not supported in version 1: Windows on ARM (may run under emulation, untested), Linux, macOS 11 and earlier.
- Critical-path libraries and what they need:
  - ProseMirror: `contenteditable`, Selection and Range, `beforeinput`, composition events. Available on both targets at their minimums. Verified by automated editor tests on both.
  - pdf-lib with fontkit: typed arrays, `TextEncoder`, `Promise`. Available on both. Verified by a PDF export test that runs inside the packaged app on both platforms, not only in Node.
  - Tauri file watching: the operating system's native file notification service on each platform. Verified by tests that modify a file in three ways (in place, write-then-rename, delete-then-create) on both platforms.
- Fonts: Courier Prime and Inter are bundled in the app. No font is fetched at runtime.
- The layout engine and the Fountain reader and writer must give identical results in Node (where most tests run) and in both webviews. A fixture test asserts this inside the packaged app.

### Distribution, versioning and updates

- Installers: a universal `.dmg` for macOS and an x64 NSIS `.exe` for Windows, attached to a GitHub Release.
- Versions are three numbers, `major.minor.patch`, with no suffix.
- Automatic update uses the Tauri updater plugin:
  - Update packages: on macOS the `.app.tar.gz` built from the universal app; on Windows the NSIS `-setup.exe`. Each has a `.sig` signature file. `createUpdaterArtifacts` is set to `true`.
  - Endpoint: `https://github.com/<owner>/<repo>/releases/latest/download/latest.json`. The file lists the version and, for `darwin-aarch64`, `darwin-x86_64`, and `windows-x86_64`, a download URL and the contents of the matching `.sig` file. Both macOS entries point to the same universal package. The release workflow generates the file.
  - Update signing is separate from operating system code signing and is mandatory in the plugin. A key pair is generated once. The public key is in the app's configuration. The private key and its password are stored as GitHub Actions secrets, with an offline backup held by the owner.
  - If the private key is lost, existing installs can no longer be updated automatically; those users must download a new installer by hand. The backup exists to prevent this.
  - Windows install mode: `passive` (a small progress window, no questions). The app exits before the installer runs; this is a limitation of Windows installers.
  - A draft or pre-release GitHub Release is never offered, because the endpoint follows the latest published release.
- Updating by hand (downloading a newer installer and installing over the old one) must also work.
- Scripts are untouched by any update because they live outside the app. Settings and snapshots must survive.
- Unverified, to be proven in phase 1 with two dummy versions before any feature work: that an unsigned app replaced by the updater launches on macOS without a new Gatekeeper block, on Intel and Apple silicon; that the updater-run installer on Windows 10 and Windows 11 completes without a SmartScreen block; that install can be deferred to quit on both platforms.
- Unsigned builds, version 1:
  - macOS: the build is ad-hoc signed so it can run on Apple silicon. Gatekeeper still blocks the first launch. Documented unblock: try to open the app, then go to System Settings, Privacy & Security, and choose "Open Anyway". Unverified: exact wording and steps on macOS 12 through the current release must be checked on real machines and screenshotted for the README.
  - Windows: SmartScreen shows "Windows protected your PC". Documented unblock: "More info", then "Run anyway". Unverified: check on Windows 10 and Windows 11.
- File association for `.fountain` is offered, not forced, so the app does not take the file type from another Fountain app without consent. Unverified: how each installer type offers this choice.

### Build and CI budget

- The repository is public. Standard GitHub-hosted runners are free for public repositories, so CI cost is $0.
- Every push: unit tests on Linux (fast, covers the layout engine, Fountain, merge logic).
- Every pull request to main: unit tests plus editor and packaged-app tests on macOS and Windows.
- Release: a version tag builds both installers and both update packages, signs the update packages with the update key, generates `latest.json`, and creates a draft GitHub Release. Publishing the draft is what makes the update available to installed apps.
- If the repository is ever made private, macOS minutes count 10 times and Windows 2 times against the plan's allowance; the pipeline would need a budget before that change.

### Known limitations

- Unsigned installers trigger operating system warnings.
- Automatic update on unsigned builds is unproven until phase 1. A platform where it fails falls back to a notice with a download link.
- Automatic update depends on one private signing key. Losing it ends automatic updates for existing installs.
- A user who turns updates off, or who is always offline, stays on their installed version.
- Same-paragraph edits by the writer and an AI tool within the autosave window resolve in favour of the file on disk, with the writer's text saved to a recovery file.
- Shot, Text, beat status, storylines, and the scratchpad are conventions on top of Fountain. Other apps show them as notes or ignore them.
- Dual dialogue, lyrics, centred text, forced page breaks, and scene numbers found in a file are preserved but not laid out as such.
- File change detection can be delayed on network drives and cloud-sync folders. The re-check on window focus limits, but does not remove, this.
- Page counts will differ slightly from other screenwriting apps.
- English interface only. Right-to-left and complex-script text is not laid out correctly by the character-count engine.
- One script open at a time.

## Milestones & sequencing

### Project estimate

- Development: roughly 10 to 14 weeks of part-time work by one person directing an AI coding agent, test-first. This is an estimate, not a commitment; the editor and the outside-change merge carry the most uncertainty.
- The estimate covers feature-complete builds on both platforms. It does not include time lost to operating system behaviour discovered late; the phases below pull that risk forward.

### Team size

- One owner (product, design, review, device testing).
- One AI coding agent (implementation, tests).

### Suggested phases

1. **Foundations (weeks 1 to 2).** Repository, CI on all three runners, empty Tauri app that installs and launches on both platforms, unblock steps verified and documented. Update signing key generated and backed up. Two dummy versions released to prove automatic update end to end on both platforms, or to trigger the fallback. Proves distribution and updating before features exist.
2. **Core logic, no interface (weeks 2 to 5).** Fountain reader and writer with round-trip tests. Layout engine with pagination rules. Transition table. Merge logic. All in plain TypeScript, all test-first.
3. **Script editor (weeks 4 to 8).** ProseMirror editor, element keys, autocomplete, emphasis, undo, find, page break display, status bar, zoom, themes.
4. **Files and AI hand-over (weeks 6 to 9).** Create, open, autosave, atomic write, file watching, silent reload, merge, recovery file, snapshots, format guide.
5. **Outline (weeks 8 to 11).** Beats, templates, scene cards, summaries, moving scenes, storylines, act breaks, story shape strip, grouped navigator.
6. **Title page, scratchpad, focus mode, export (weeks 10 to 12).** PDF export verified inside the packaged app on both platforms.
7. **Hardening and release (weeks 12 to 14).** Manual device checks, kill tests, performance on reference machines, README, first public release.

### External dependencies

- None gate version 1. No store review, no entitlement, no certificate. The update signing key is generated locally at no cost.
- Later, separate from development time: an Apple Developer account ($99 per year) for signing and notarisation, and a Windows code-signing certificate (commonly several hundred dollars per year). Each has its own approval or issuing wait that the project does not control.

## User stories

Fixtures named in the criteria are fixed test files kept in the repository:

- `late-shift.fountain`: 6 scenes, 7 Story Spine beats (beats 2 and 7 have no scenes), 2 storylines, title page, scratchpad.
- `feature-120.fountain`: the 120-page reference script.
- `messy-ai.fountain`: a deliberately imperfect file (mixed-case character names, a heading with no `INT.`, dual dialogue, a centred line, CRLF line endings).

Window sizes named in the criteria: smallest 1024×640, common 1440×900, largest 2560×1440.

### Install and platform lifecycle

**US-001: Install on macOS**
As a writer, I want to install the app on my Mac, so that I can start writing.
Acceptance criteria:
- The `.dmg` opens and shows the app and an Applications shortcut.
- After the documented unblock step, the app launches on macOS 12 on Intel and on Apple silicon. `[manual]` Owner checks on one machine of each kind before each release.
- The README shows the unblock step with screenshots taken on a named macOS version. `[manual]` Owner checks before first release.
- No administrator password is requested.

**US-002: Install on Windows**
As a writer, I want to install the app on my Windows PC, so that I can start writing.
Acceptance criteria:
- The installer runs for the current user without administrator rights.
- After "More info" then "Run anyway", installation completes on Windows 10 21H2 and Windows 11. `[manual]` Owner checks on one machine of each before each release.
- If WebView2 is missing, the installer installs it; with no internet connection it stops with a message that names WebView2 and says a connection is needed. `[manual]` Owner checks once on a clean Windows 10 virtual machine.
- The installer offers, and does not force, opening `.fountain` files with this app.

**US-003: First launch**
As a writer, I want a clear starting point, so that I know what to do first.
Acceptance criteria:
- First launch shows a start screen with New script, Open, and an empty recent list.
- The app makes no network request before the writer has seen the start screen, other than the update check.
- The app is not in full screen.

**US-004: Update without losing anything**
As a writer, I want any update to keep my settings and scripts, so that updating is safe.
Acceptance criteria:
- Going from version 1.0.0 to 1.0.1, by automatic update or by installing the 1.0.1 installer over 1.0.0, keeps theme, default paper size, zoom, recent files, and all snapshots.
- A script that was open in 1.0.0 opens unchanged in 1.0.1; a byte comparison of the file before and after the update shows no difference.
- Installing an older version over a newer one keeps settings it understands and ignores settings it does not, without an error.
- After an automatic update on macOS 12 (Intel and Apple silicon), Windows 10 21H2, and Windows 11, the app launches without a new operating system warning. `[manual]` Owner checks with the two dummy versions in phase 1 and again before first public release. A platform that fails this uses US-009.

**US-005: Uninstall**
As a writer, I want to remove the app, so that nothing is left running.
Acceptance criteria:
- Uninstalling removes the app and leaves every script file untouched.
- The README names the settings and snapshots folders so the writer can delete them by hand.
- No background process remains after uninstall, and no update check runs. `[manual]` Owner checks once per platform.

**US-006: Automatic update**
As a writer, I want the app to update itself, so that I always have the latest version without downloading anything.
Acceptance criteria:
- With the app at 1.0.0 and `latest.json` reporting 1.0.1, the app downloads the update in the background within 1 minute of launch and shows a notice "Update ready" that does not take focus.
- A running app checks again every 24 hours. The interval is tested with a controllable clock, not by waiting.
- Typing, saving, and outside-change reloading continue to work during the download.
- The app never quits or restarts by itself while a script is open.
- Choosing "Restart now" completes any pending save, installs the update, and reopens the app with the same script.
- Quitting with an update ready completes any pending save, then installs the update. The next launch runs 1.0.1.
- On Windows the installer runs in passive mode: a progress window and no questions.
- An update whose signature does not match the app's public key is discarded, the installed version stays, and the log records the version offered and the verification error.
- `latest.json` reporting a version equal to or lower than the installed one does nothing.
- With no internet connection, an unreachable endpoint, or malformed `latest.json`, nothing is shown, the log records the cause, and the next check proceeds as scheduled.
- A download interrupted by quitting, sleep, or loss of connection leaves the installed version working; a partial download is never installed; the next check starts again.
- If the process is terminated during install, the next launch runs either complete 1.0.0 or complete 1.0.1. `[manual]` Owner checks on both platforms before first public release.
- The check and download requests contain no script content, file name, or identifier.

**US-008: Control updates**
As a writer, I want to turn automatic updates off or check by hand, so that I decide when my tools change.
Acceptance criteria:
- A setting "Update automatically" is on by default and persists.
- With the setting off, the app makes no network request at any time unless the writer chooses "Check for updates".
- "Check for updates" reports one of: "You have the latest version (1.0.1)", "Update ready", or "Could not check" with the cause.
- The Help menu shows the installed version number.

**US-009: Fallback when self-update is not possible**
As a writer on a platform where unsigned self-update fails, I want to be told about new versions, so that I can update by hand.
Acceptance criteria:
- On a platform marked as fallback in the build configuration, the app checks as in US-006 and downloads nothing.
- A notice says a newer version exists, gives its number, and links to the release page.
- The notice can be dismissed and does not reappear for that version.
- The README states which platforms, if any, use the fallback in each release.

**US-007: Sleep, reboot, and crash**
As a writer, I want the app to survive my laptop sleeping or crashing, so that I lose nothing.
Acceptance criteria:
- After the computer sleeps and wakes with a script open, typing works and autosave still writes. `[manual]` Owner checks on both platforms before each release.
- If the file changed on disk while the computer slept, the change is applied on wake or when the window gains focus.
- After a forced termination, reopening the script shows every change made more than 2 seconds before termination.
- After a reboot the app does not start by itself.

### Creating and opening scripts

**US-010: Create a script**
As a writer, I want to create a new script, so that I can start writing.
Acceptance criteria:
- New script asks for a file name, a folder, and a beat source (Free or Story Spine), then creates the `.fountain` file.
- With Free, the file contains one empty scene heading position and no beats.
- With Story Spine, the file contains the seven beats in order, each with no scenes, and the Outline shows "7 of 7 beats have no scenes yet".
- The Script view opens with the cursor in an empty Scene Heading.
- If the chosen file name exists, the system dialog's own replace confirmation is the only prompt.
- If the folder is not writable, a message names the folder and the operating system's error text, and no script is opened.

**US-011: Open a script**
As a writer, I want to open an existing script, so that I can continue it.
Acceptance criteria:
- Open works from the file dialog, drag-and-drop onto the window, the recent list, and double-click of an associated file.
- `late-shift.fountain` opens showing 6 scenes, 7 beats, 2 storylines, the title page fields, and the scratchpad text.
- Opening a script does not modify the file: its bytes and modification time are unchanged until the writer edits.
- A recent-list entry whose file no longer exists shows "File not found" with the path and offers to remove the entry.

**US-012: Open an imperfect file**
As an AI-assisted writer, I want a file written by an AI tool to open even if it is not perfect, so that I can fix it by hand.
Acceptance criteria:
- `messy-ai.fountain` opens without an error dialog.
- A mixed-case name line and the dialogue under it both open as Action, because Fountain only recognises upper-case names; each such line is listed in "File notes" with its line number.
- The dual dialogue and centred lines appear as plain lines, are listed in "File notes", and are written back byte-for-byte when another paragraph is edited.
- CRLF line endings are preserved on save.
- A file that is not valid UTF-8 opens with a message naming the encoding problem and is opened read-only.

**US-013: Switch scripts**
As a writer, I want to open another script while one is open, so that I can move between projects.
Acceptance criteria:
- Opening a second script first completes any pending save of the first, then replaces it.
- No "save changes?" prompt appears.
- Opening the script that is already open does nothing except bring the window forward.

### Writing in the script editor

**US-020: Move between elements with Enter and Tab**
As a writer, I want Enter, Tab, and Shift+Tab to pick the next element, so that I never format by hand.
Acceptance criteria:
- For each of the 8 elements, Enter, Enter on an empty line, Tab, and Shift+Tab produce the element given in the transition table (32 cases, each with an automated test).
- Tab never inserts a tab character and never moves focus out of the editor.
- Tab on a line with text changes that line's element and keeps its text and cursor position.
- The behaviour is the same in WKWebView on macOS 12 and WebView2 on Windows 10 21H2.

**US-021: Choose an element directly**
As a writer, I want to click an element name, so that I can fix a line's type.
Acceptance criteria:
- Clicking an element in the element bar sets the current line to that element and returns focus to the editor at the same cursor position.
- The element bar always highlights the element of the line holding the cursor.
- With a selection across several lines, all selected lines change.
- At 1024×640 every element button is reachable without horizontal scrolling of the window.

**US-022: See what the next key will do**
As a writer, I want the status bar to show the next element for each key, so that I learn the flow.
Acceptance criteria:
- With the cursor in Dialog, the status bar reads Enter: Character, Tab: Parenthetical, Shift+Tab: Action.
- The hint updates within 100 ms of the cursor moving to a line of a different element.

**US-023: Automatic upper case**
As a writer, I want headings, shots, names, and transitions in capitals, so that the script is formatted correctly.
Acceptance criteria:
- Text typed in Scene Heading, Shot, Character, or Transition is stored in upper case in the file.
- Changing an Action line "he runs" to Scene Heading stores "HE RUNS".
- Changing a Character line "MAYA" to Action keeps "MAYA" and does not lower-case it.

**US-024: Automatic parenthetical**
As a writer, I want `(` in dialogue to start a parenthetical, so that I do not switch elements by hand.
Acceptance criteria:
- Typing `(` as the first character of an empty Dialog line converts the line to Parenthetical containing `()` with the cursor between the brackets.
- Typing `(` anywhere else in Dialog inserts a plain `(`.
- Backspace on an empty `()` Parenthetical returns the line to an empty Dialog.

**US-025: Autocomplete**
As a writer, I want names, headings, shots, and transitions suggested, so that I type less and stay consistent.
Acceptance criteria:
- In `late-shift.fountain`, typing `M` on a Character line offers MAYA; Enter accepts it and moves to Dialog.
- On an empty Scene Heading, typing `I` offers `INT.` and `INT./EXT.`.
- After `INT. `, typing `L` offers LAUNDROMAT; after ` - `, the list offers times of day already used in the script.
- Esc closes the list and leaves the typed text.
- The list never appears in Action, Dialog, Parenthetical, or Text.
- While the writer is mid-word, a partial value is never treated as a known name: typing `MA` then moving to another line does not add a suggestion that was not accepted or completed as a full line.

**US-026: Emphasis**
As a writer, I want bold, italic, and underline, so that I can stress words.
Acceptance criteria:
- Each applies to the selection from the toolbar and from Ctrl/Cmd+B, I, U.
- Saved text uses `**`, `*`, and `_` and reopens with the same emphasis.
- Emphasis markers do not count toward characters per line in layout.

**US-027: Undo and redo**
As a writer, I want undo and redo, so that I can reverse mistakes.
Acceptance criteria:
- Undo reverses, in order, typing, element changes, emphasis, pastes, card moves made in the Outline, summary edits, and changes applied from outside the app.
- Redo restores them.
- After undoing an outside change, the next autosave writes the undone version to the file.

**US-028: Copy and paste**
As a writer, I want copy and paste to behave predictably, so that I can restructure.
Acceptance criteria:
- Copying a Character and Dialog pair and pasting elsewhere produces a Character and Dialog pair.
- Pasting three paragraphs of plain text from another program creates three Action lines.
- Pasting into the middle of a line splits it only if the pasted content has more than one paragraph.

**US-029: Find**
As a writer, I want to find text, so that I can jump to it.
Acceptance criteria:
- Find highlights all matches, shows "n of m", and moves with next and previous.
- Search ignores case and ignores emphasis markers.
- No match shows "No results" and moves nothing.

**US-030: Zoom**
As a writer, I want to enlarge the page, so that I can read comfortably.
Acceptance criteria:
- Zoom levels 100%, 125%, 150%, 200% scale the page and text.
- Zoom never changes line breaks or page breaks.
- At 200% and 1024×640 the page scrolls horizontally inside its area and all controls stay reachable.

**US-031: Scene navigator**
As a writer, I want a list of scenes beside the script, so that I can move around.
Acceptance criteria:
- `late-shift.fountain` shows 6 scenes grouped under their beats, each with its page number; beats with no scenes are listed with "No scenes".
- Clicking a scene scrolls the script to its heading and places the cursor there.
- The scene containing the cursor is highlighted.
- Below a window width of 1100 the navigator collapses to a button; at 1024×640 it opens over the page and closes on selection.

### Page layout

**US-040: Standard layout**
As a writer, I want the page laid out in screenplay format, so that the script looks professional.
Acceptance criteria:
- Each element wraps at the characters per line in the layout table; a 61-character Action line wraps to two lines, a 60-character line does not.
- A word longer than the column is broken at the column width.
- Blank lines follow FR-023.
- Layout output for `late-shift.fountain` is identical in Node, in the packaged macOS app, and in the packaged Windows app.

**US-041: Page breaks**
As a writer, I want pages to break sensibly, so that the script reads well.
Acceptance criteria:
- US Letter pages hold 52 body lines; A4 pages hold 56.
- Each rule in FR-024 has a test: heading at page bottom moves; character cue stays with its first following line; parenthetical never last; dialog split with 3 lines keeps it whole; dialog split with 4 or more lines available splits 2 and 2 or better with `(MORE)` and `(CONT'D)`; action of 3 lines at a boundary moves whole.
- Page 1 has no number; page 2 shows `2.` at top right.
- `feature-120.fountain` produces the same page count and the same first line on every page on macOS and Windows.

**US-042: Page breaks while typing**
As a writer, I want to see page breaks as I write, so that I know my length.
Acceptance criteria:
- Typing a line that pushes content onto a new page shows the new page break within 100 ms on the reference machines.
- Page break markers cannot be selected, deleted, or typed into.
- The status bar shows current page and total pages.

**US-043: Paper size**
As a writer, I want US Letter or A4, so that the script prints on my paper.
Acceptance criteria:
- Changing paper size changes lines per page and leaves every line break unchanged.
- The choice is saved in the script file and restored on open.
- A new script uses the default paper size from settings.

### Outline and beats

**US-050: See the plan**
As a writer, I want my beats and scenes on one screen, so that I can judge the whole story.
Acceptance criteria:
- `late-shift.fountain` shows 7 beat rows in order with their scenes as cards to the right.
- The header reads "2 of 7 beats have no scenes yet".
- Beats 2 and 7 show "No scenes"; beat 1 shows "Done"; the others show "In progress".
- At 1024×640 every beat and card is reachable by vertical scrolling with no horizontal scrolling.

**US-051: Manage beats**
As a writer, I want to add, name, describe, reorder, and delete beats, so that the plan is mine.
Acceptance criteria:
- A new beat can be inserted at any position and is saved as a level-2 section.
- Renaming or describing a beat updates the file within the autosave window.
- Reordering a beat moves the beat and all its scenes in the script.
- Deleting a beat with scenes keeps the scenes; they belong to the beat above, or are Unassigned if none.
- Deleting requires no confirmation and is reversible with undo.

**US-052: Mark a beat done**
As a writer, I want to tick a beat as done, so that I know what is finished.
Acceptance criteria:
- Done can be set only on a beat with at least one scene.
- Done is saved as `[[beat: done]]` under the beat and restored on open.
- Removing the last scene from a Done beat returns it to "No scenes" and removes the note.

**US-053: Write an empty beat**
As a writer, I want to start writing straight from an empty beat, so that planning leads into writing.
Acceptance criteria:
- "Write this beat" on beat 2 of `late-shift.fountain` creates an empty Scene Heading after beat 2's description and before beat 3, switches to Script, and places the cursor in it.
- The header count becomes "1 of 7" only once the heading has text; an empty heading does not count as a scene.
- Leaving the heading empty and switching away removes it.

**US-054: Scene summaries**
As a writer, I want a one-line summary per scene, so that the outline reads as a story.
Acceptance criteria:
- Editing a card's summary saves it as a synopsis line under the scene heading.
- A summary containing a line break is saved as one line with the break replaced by a space.
- Clearing a summary removes the synopsis line and the card shows "What happens in this scene?".

**US-055: Move scenes**
As a writer, I want to move scenes around, so that I can restructure.
Acceptance criteria:
- Dragging scene 4 above scene 2 moves its heading and everything up to the next heading or section, and renumbers the cards.
- Dragging a card into another beat moves the text under that beat.
- The card's "Move" menu offers Move up, Move down, and Move to beat, and gives the same results as dragging.
- One undo reverses one move.
- Text before the first scene heading in a beat stays with the beat and does not move with any scene.

**US-056: Unassigned scenes**
As a writer, I want scenes with no beat to be visible, so that nothing hides.
Acceptance criteria:
- Scenes above the first beat appear in an "Unassigned" row at the top.
- A script with no beats shows all scenes as Unassigned and offers "Add beats" with Free and Story Spine.
- Applying a template to a script that already has scenes adds the beats after the existing content and moves no scene.

**US-057: Story shape**
As a writer, I want a strip showing scene lengths by beat, so that I can see pacing.
Acceptance criteria:
- Each scene is one block whose width is proportional to its length in eighths of a page.
- Blocks are grouped by beat; beats with no scenes show a fixed-width dashed gap.
- Each block has an accessible name giving scene number, length, and storyline.
- Clicking a block scrolls to that scene's card.

**US-058: Storylines**
As a writer, I want to tag scenes with a storyline, so that I can see where a thread drops out.
Acceptance criteria:
- A storyline can be created, renamed, and deleted.
- A scene has zero or one storyline, saved as `[[storyline: Name]]` under its heading.
- Renaming a storyline updates every scene that uses it in one undo step.
- Deleting a storyline removes the note from its scenes and keeps the scenes.
- Colours come from a fixed list in order of first appearance in the file; the first six are distinguishable in light and dark themes at a contrast of at least 3:1 against the card. The storyline name is always shown with the colour.
- A storyline name written by an AI tool that the app has not seen before appears in the list on reload.

**US-059: Act breaks**
As a writer, I want optional act breaks, so that I can group beats if my script uses acts.
Acceptance criteria:
- Act breaks are off for a new script, and the Outline shows no act headings.
- Turning them on allows inserting a named act break between any two beats, saved as a level-1 section.
- Removing an act break keeps every beat and scene.
- A file containing level-1 sections opens with act breaks on.
- Nothing in the app requires a script to have acts or assumes three.

### Title page, scratchpad, focus mode, themes

**US-060: Title page**
As a writer, I want to fill in a title page, so that my script has a proper front page.
Acceptance criteria:
- The six fields save to the Fountain title page keys named in "Data storage and privacy" and restore on open.
- The preview updates as the writer types.
- Contact accepts several lines.
- An empty field is omitted from the file and the preview.
- At 1024×640 the form and preview stack vertically and both are reachable by scrolling.

**US-061: Scratchpad**
As a writer, I want a place for loose notes, so that ideas stay with the script.
Acceptance criteria:
- Scratchpad text saves in the trailing `/* page-one` block and restores on open.
- The panel collapses, expands, and resizes; its state is remembered in settings.
- Text containing `*/` is saved so that the block still closes correctly and reopens with the same text.
- Scratchpad text never appears in the PDF.

**US-062: Enter focus mode**
As a writer, I want only the page on screen, so that I can concentrate.
Acceptance criteria:
- The Focus button and the shortcut put the window in full screen showing only the page and the bottom bar.
- The top bar, element bar, navigator, scratchpad, and status bar are not visible.
- Enter, Tab, Shift+Tab, and autocomplete behave as in the normal view.
- The bottom bar hides after 2 seconds of typing and reappears on mouse movement.

**US-063: Leave focus mode**
As a writer, I want an obvious way out of focus mode, so that I am never stuck.
Acceptance criteria:
- Esc, the shortcut, and the "Exit focus" button each return the window to its previous size and position.
- Esc closes an open autocomplete list first; a second Esc exits.
- Quitting in focus mode and relaunching opens the app in its normal view.
- The operating system's own full-screen exit (green button on macOS, F11-style behaviour on Windows) also restores the normal view. `[manual]` Owner checks on both platforms before each release.

**US-064: Themes**
As a writer, I want light and dark themes, so that I can write comfortably at any hour.
Acceptance criteria:
- Light, dark, and match-system are available; the choice persists.
- With match-system, changing the operating system theme changes the app without a restart. `[manual]` Owner checks on both platforms.
- In every theme, body text meets a contrast of at least 4.5:1 against its background.
- The PDF is always black text on white, whatever the theme.

### Saving and working with AI tools

**US-070: Automatic saving**
As a writer, I want my work saved without thinking about it, so that I never lose it.
Acceptance criteria:
- A change is written to the file within 1 second of the last keystroke.
- During continuous typing, a save still happens at least every 5 seconds.
- Ctrl/Cmd+S saves immediately and shows nothing.
- There is no "unsaved changes" prompt on close; closing completes the pending save first.

**US-071: Safe saving**
As a writer, I want a save never to damage my file, so that a crash cannot corrupt it.
Acceptance criteria:
- A save writes a temporary file in the same folder and replaces the script in one step.
- In 200 forced terminations at random points during saving `feature-120.fountain`, the script file is each time a complete, parseable earlier or later version.
- If the disk is full or the file is read-only, the document stays open and editable, a notice gives the operating system's error text and the path, and saving retries every 10 seconds until it succeeds.
- Two saves never run at once; a change during a save triggers one further save after it finishes.

**US-072: Round-trip fidelity**
As an AI-assisted writer, I want the app to change only what I changed, so that the AI tool's view of the file stays stable.
Acceptance criteria:
- Opening `late-shift.fountain`, editing one Action paragraph, and saving changes only that paragraph's bytes.
- Opening `messy-ai.fountain`, editing one paragraph, and saving leaves every other line byte-identical, including non-standard spacing and unsupported features.
- Opening and closing a file with no edit leaves bytes and modification time unchanged.
- Each element type saves and reopens as the same element, including: a Character name with lower-case letters (written with `@`), a Scene Heading with no `INT.` or `EXT.` (written with `.`), an upper-case Action line (written with `!`), a Transition not ending in `TO:` (written with `>`), a Shot, and a Text line.

**US-073: An AI tool edits the open script**
As an AI-assisted writer, I want an outside change to appear in the app by itself, so that I never reload or import.
Acceptance criteria:
- With `late-shift.fountain` open and no pending changes, appending a scene to the file from outside shows the scene in the Script view, the navigator, and the Outline within 1 second, with no prompt.
- The cursor stays in the same element when that element still exists; otherwise it moves to the nearest surviving element above.
- The scroll position does not jump when the change is outside the visible area.
- The change is one undo step.
- It works when the outside tool writes in place, writes a temporary file and renames it, or deletes and recreates the file, on macOS 12 and Windows 10 21H2.
- If a file event is missed, bringing the window to the front applies the change.
- The app does not react to its own saves.

**US-074: The writer edits while an AI tool is working**
As an AI-assisted writer, I want to keep typing while an AI tool edits other parts, so that we do not block each other.
Acceptance criteria:
- With an unsaved edit in scene 1, an outside change to scene 5 results in a document and a file containing both.
- With an unsaved edit in a paragraph that the outside change also altered, the document shows the outside version, and the writer's version of that paragraph is saved to `<script name>.recovered-<number>.fountain` in the same folder.
- A notice names the recovery file, does not take focus, and does not interrupt typing.
- No modal dialog appears in either case.

**US-075: An AI tool edits while the app is closed**
As an AI-assisted writer, I want the app to pick up changes made while it was closed, so that the file is the single source of truth.
Acceptance criteria:
- A file changed while the app was closed opens showing the changed content.
- No message about the change is shown.

**US-076: Snapshots**
As a writer, I want earlier versions kept, so that I can recover from a bad AI edit.
Acceptance criteria:
- Before any outside change is applied, the previous version is stored as a snapshot.
- A snapshot is stored after every 10 minutes in which at least one edit was made.
- The 30 most recent snapshots per script are kept; older ones are removed.
- "Open snapshots folder" opens the folder for the current script in the system file manager.
- Snapshot file names contain the script name and a sequence number, and sort in order of creation.

**US-077: Format guide for AI tools**
As an AI-assisted writer, I want a guide I can give to an AI tool, so that it writes files the app opens cleanly.
Acceptance criteria:
- "Save format guide next to script" writes `PAGE-ONE-FORMAT.md` in the script's folder.
- The guide covers every convention in "Data storage and privacy" with a complete example.
- A file that follows the guide exactly opens with an empty "File notes" list.
- The same guide is in the repository.

**US-078: The file goes missing**
As a writer, I want to keep my work if the file is moved or deleted, so that an outside mistake does not cost me the script.
Acceptance criteria:
- If the open file is deleted or renamed outside the app, the document stays open and a notice gives the last known path.
- "Save a copy as" writes the current document to a new location and continues from there.
- If the file reappears at the same path with different content, it is treated as an outside change.
- If the file becomes read-only, editing continues and US-071's save-failure behaviour applies.

**US-079: File access is limited**
As a writer, I want the app to touch only my scripts and its own data, so that it cannot affect other files.
Acceptance criteria:
- The app's native permissions allow reading and writing only files chosen by the writer, the recovery and guide files in a script's folder, and the app's settings and snapshots folders.
- A test confirms that a request from the interface for any other path is refused.
- The app's configuration allows no remote content and no network host other than GitHub's release hosts used for update checks and downloads.

### Export

**US-080: Export PDF**
As a writer, I want a PDF of my script, so that I can share it.
Acceptance criteria:
- Export asks for a location, defaulting to the script's folder and name with `.pdf`.
- For `late-shift.fountain` and `feature-120.fountain`, the PDF has the same page count and the same first line on every page as the editor.
- The title page is page one of the PDF when Title is filled in, has no page number, and does not change script page numbering.
- Courier Prime is embedded; text is selectable; bold, italic, and underline appear.
- Export runs inside the packaged app on macOS 12 and Windows 10 21H2, not only in a development environment.
- `feature-120.fountain` exports in under 5 seconds on the reference machines.
- The writer can keep typing during export; the PDF reflects the document as it was when export started.
- If the destination cannot be written, a message gives the path and the operating system's error text, and no partial PDF is left behind.

**US-081: Export plain text**
As a writer, I want a formatted text file, so that I can paste the script elsewhere.
Acceptance criteria:
- The `.txt` file indents each element with spaces to its column and wraps at its characters per line.
- No Fountain markers, notes, beats, or scratchpad text appear.
- Line endings follow the platform (CRLF on Windows, LF on macOS).

### Settings and window

**US-090: Settings persist**
As a writer, I want my preferences remembered, so that I set them once.
Acceptance criteria:
- Theme, default paper size, zoom, scratchpad state, automatic updates on or off, window size and position, and the 10 most recent files persist across launches.
- A corrupt or unreadable settings file is replaced with defaults at launch, the unreadable file is kept beside it with a `.bad` suffix, and a notice says so.

**US-091: Window sizes**
As a writer, I want the app usable on small and large screens, so that it works on any laptop.
Acceptance criteria:
- The window cannot be made smaller than 1024×640.
- At 1024×640, 1440×900, and 2560×1440, every control on Script, Outline, and Title Page is reachable, and no text overlaps or is cut off.
- At 2560×1440 the page stays centred at its true width and does not stretch.
- If the saved window position is on a display that is no longer connected, the window opens on the main display.

**US-092: Keyboard access**
As a writer, I want every action reachable by keyboard, so that I can work without a mouse.
Acceptance criteria:
- Every button and menu item can be reached and activated with the keyboard.
- Focus is always visible.
- A shortcut list is available from the Help menu and matches the actual shortcuts on each platform.
