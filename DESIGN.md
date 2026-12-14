# Design

Appearance for Page One. Behaviour is in `PRD.md`; where they disagree, `PRD.md` wins.

The files in `design/` are the approved mockups, exported from a design canvas. They are reference markup, not runnable code: read them for structure, spacing, and copy. They load fonts from a font host and show "1." on page one; the app does neither.

## 1. Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#EEF0F3` | `#0F1114` | Workspace behind the page |
| `--chrome` | `#FFFFFF` | `#181B20` | Top bar, toolbars, status bar, popovers |
| `--panel` | `#F7F8FA` | `#14171B` | Side panels |
| `--line` | `#DDE1E7` | `#2A2F37` | Borders, dividers |
| `--text` | `#1B1F26` | `#E7EAEE` | Interface text |
| `--muted` | `#5B6472` | `#9AA3B0` | Secondary text |
| `--page` | `#FFFFFF` | `#1C1F25` | The script page, cards |
| `--ink` | `#111318` | `#E9ECEF` | Script text |
| `--accent` | `#B83A0A` | `#FF9E63` | Primary action, selection, current item |
| `--soft` | `#FCE9DC` | `#3A2416` | Selected background |
| `--slug` | `#ECEEF2` | `#282D36` | Scene heading band |
| `--on` | `#FFFFFF` | `#0F1114` | Text on accent |

One accent only. No gradients. The script page is the brightest surface in light mode. Exported PDFs are always black on white.

Storyline colours, assigned in order of first appearance, each always shown with the storyline's name. Each colour is at least 3:1 against the card (`--page`) and its text at least 4.5:1 on it, in both themes (PRD US-058-AC5). Light colour 2 and dark colours 4 and 6 differ between themes for that reason (S10); the app's values are in `src/features/storylines/colours.ts` and a test checks this table against them.

| Order | Light | Text on it | vs card | Text contrast | Dark | Text on it | vs card | Text contrast |
|---|---|---|---|---|---|---|---|---|
| 1 | `#0F766E` | `#FFFFFF` | 5.47:1 | 5.47:1 | `#0F766E` | `#FFFFFF` | 3.02:1 | 5.47:1 |
| 2 | `#B7791F` | `#1B1F26` | 3.64:1 | 4.54:1 | `#F2A93B` | `#1B1F26` | 8.27:1 | 8.27:1 |
| 3 | `#64748B` | `#FFFFFF` | 4.76:1 | 4.76:1 | `#64748B` | `#FFFFFF` | 3.47:1 | 4.76:1 |
| 4 | `#9F3A52` | `#FFFFFF` | 6.56:1 | 6.56:1 | `#C04D69` | `#FFFFFF` | 3.54:1 | 4.66:1 |
| 5 | `#4D7C3A` | `#FFFFFF` | 4.93:1 | 4.93:1 | `#4D7C3A` | `#FFFFFF` | 3.35:1 | 4.93:1 |
| 6 | `#8A5A2B` | `#FFFFFF` | 5.87:1 | 5.87:1 | `#9C6530` | `#FFFFFF` | 3.39:1 | 4.86:1 |

The original single list used `#F2A93B` for colour 2 (2.00:1 on the light card), `#9F3A52` for 4 (2.52:1 on the dark card) and `#8A5A2B` for 6 (2.81:1 on the dark card).

After the sixth, the list repeats. A scene with no storyline uses colour 3's grey with the label "No storyline".

## 2. Type
- Interface: Inter, 13px base; 12px for labels and status; 14 to 16px for headings; 24px for a view title.
- Script: Courier Prime 12pt (16px at 100% zoom), line height exactly 16px, so 6 lines per inch at 96 dpi.
- Small section labels: 12px, weight 600, upper case, letter spacing 0.04em, `--muted`. One exception: the scene navigator's beat group headings read "Beat: <title>" with the title as written (not upper-cased), because the beat is not shown on the Script canvas and the navigator is where its name is read (owner decision, PR #39). The navigator's "Unassigned" heading stays upper case.
- Both fonts are bundled. Nothing is loaded from the network.

## 3. Shared pieces
- **Top bar** (about 52px): app mark, script name and "Saved" state, view switcher (Script, Outline, Title Page) as a segmented control in the centre, theme button, Export button (accent). On Windows the File, Edit, View, Help menu buttons sit at the right of the top bar; on macOS they are not in the window, because those menus are in the system menu bar (PRD US-099). The view switcher is centred in the bar (PRD US-091-AC6). The name beside the mark is the open script's file name ("Page One" with none). On macOS the bar is the window's only title bar: the system title strip is hidden, the red/yellow/green window buttons sit 18px in at the bar's left, the bar has 88px padding on both sides, and it drags the window (PRD US-099-AC6). In focus mode on macOS a 28px `--bg` strip stays at the top for the window buttons.
- **Buttons**: 32px high in toolbars, 36px for primary; radius 7 to 8px; secondary buttons have a `--line` border on `--chrome`.
- **Notices**: bottom-right, `--chrome` with `--line` border and soft shadow, never take focus.
- **Status bar** (about 28px): left, page and scene position, word count, script type and paper; right, key hints as small keycaps with the next element name.
- **Focus ring**: 2px `--accent`, visible on every control.

## 4. Screens
- **Script** (`design/Main.dc.html`, dark `Main-Dark`): element bar as a row of eight buttons, current one on `--soft` with `--accent` text; then bold, italic, underline; Find, zoom, Focus on the right. Left: scene navigator, 264px, scenes grouped under beats, each group headed "Beat: <title>". Each beat heading is a toggle with a 12px chevron (pointing right when collapsed, down when open); a collapsed beat shows its scene count in `--muted` 12px at the right, and is on `--soft` with an `--accent` title when it holds the current scene. Scenes with a summary have a 24px chevron button at the right of the row that hides or shows the summary. The navigator header has a quiet text button "Collapse all" / "Expand all" (12px, `--muted`) beside the scene count (PRD US-031-AC5..AC7). Beats themselves are not shown on the page; they stay in the document and the file. Centre: the page, 816px wide at 100%, on `--bg`, with a soft shadow. Below the page: the scratchpad, collapsible. The page uses the column positions in the PRD: one character is 9.6px at 100%.
- **Outline** (`design/Cards.dc.html`): title "Outline" with the empty-beat count, shown only while a beat has no scenes; controls for beat template, add beat, act breaks. Story shape strip in a bordered panel: one scale for every block (8px per eighth of a page, 64px per page), never narrower than the highest scene number needs, so every number shows, and never wider than one line (a scene longer than a line is drawn one line wide); beats flow onto further lines like words, a beat longer than a line wraps inside itself, beat names ("Beat 12") are never shortened, and nothing scrolls sideways (owner decision: wrap, not fit or scroll). Every second beat sits on a rounded band in `--bg` (radius 8, 6px by 8px padding) so neighbouring beats read apart; the gap between blocks takes the band colour. Scene colours stay storyline colours only (owner request, 2026-12-14). With act breaks, each act is a thin divider before its first beat: a 2px `--muted` line the height of the beat, then the act title (12px, 600, `--text`, up to 160px wide, wrapping, never shortened); the divider and that beat wrap together (owner decision: thin divider, not a new line per act). Then small section labels "Beats" over the left column and "Scenes" over the cards, lined up with the rows. Then one row per beat: left column with number and template label in small caps, the beat's own sentence, status chip, counts; right, scene cards in a grid, min 240px each. Beat descriptions and card summaries grow to fit their whole text; no resize handle. Card foot: storyline, length, then a "Fix" toggle (24px, `--line` border, `--muted`, open-padlock icon 12px) and Move. Pressed, it reads "Fixed" with a closed padlock on `--soft` in `--accent`, 600; the card is not grabbed and Move is disabled (`--muted`, title "Fixed in place") (US-113). Empty beat: dashed slot with "Write this beat" (accent).
- **Title Page** (`design/Title.dc.html`): form on the left (max 380px), live page preview on the right.
- **Focus mode** (`design/Focus.dc.html`): only the page on `--bg`, and a pill at the bottom with element, page, and "Esc Exit focus".
- **Start screen**: not mocked. Centre column on `--bg`: app mark and name, two buttons (New script as accent, Open), then the recent list as plain rows with file name and folder. Keep it as quiet as the Title Page form.
- **AI assistant panel** (not mocked; PRD US-100, US-105, US-106): a side panel on the right, 360px wide, `--panel` with a `--line` left border, below the top bar to the status bar, over the page (never pushing it) on any view. Header "AI assistant" (14px, 600) with a close button. Section label "CONNECTION": the switch "Allow AI assistants" and the state ("Off", "Listening", "Listening, 1 connected", "Not listening: …") in `--muted`; directly under the switch, always (on or off), the description in `--muted` 12px: "When on, any AI assistant you connect can read the whole open script, including the title page and scratchpad, without asking each time. Its edits are suggestions that change nothing until you accept them, unless "Let AI write without asking" is on." (PRD US-100-AC7, AC8); under it the second switch "Let AI write without asking" (PRD US-108); when on, "Claude Desktop" and "Claude Code" each with a read-only field in Courier Prime 12px on `--page` with a `--line` border, and a secondary Copy button. Section label "SUGGESTIONS (n)" with Accept all (primary, accent) on the right; directly under the label, always, the line "Suggestions are kept until you quit or open another script." in `--muted` 12px (PRD US-105-AC9); empty: "No suggestions. Ask your assistant to suggest an edit." Each suggestion is a card on `--page`, `--line` border, radius 8: first row the label (13px, 600) and a chip "AI assistant" (the In progress chip style); the note in `--muted`; the preview in Courier Prime 12px, max 240px high with its own scroll, body lines prefixed `+ ` (on `--soft`) and `− ` (`--muted`), before/after pairs labelled "Before" and "After"; then Accept (primary) and Reject (secondary), 32px. A stale card has a dashed "Stale" chip (the No scenes chip style), the line "Stale: the script changed here", and a disabled Accept. Below 1100px wide the panel keeps 360px and covers the page edge; it never scrolls the window sideways.
- **Icon** (`design/icon.svg`): orange ground, white page, "1." at top right, three grey lines.

## 5. Status chips
- No scenes: dashed `--muted` border, `--muted` text.
- In progress: `--line` border, `--text`.
- Done: `--soft` background, `--accent` text, with a tick.

Status is always a word, never colour alone.

## 6. Layout rules
- Minimum window 1024×640. Below 1100px wide the navigator collapses to a button.
- Side panels never use sticky positioning that traps scrolling. Toolbars wrap.
- Text contrast at least 4.5:1; non-text indicators at least 3:1.
