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

Storyline colours, assigned in order of first appearance, each always shown with the storyline's name:

| Order | Colour | Text on it |
|---|---|---|
| 1 | `#0F766E` | `#FFFFFF` |
| 2 | `#F2A93B` | `#1B1F26` |
| 3 | `#64748B` | `#FFFFFF` |
| 4 | `#9F3A52` | `#FFFFFF` |
| 5 | `#4D7C3A` | `#FFFFFF` |
| 6 | `#8A5A2B` | `#FFFFFF` |

After the sixth, the list repeats. A scene with no storyline uses colour 3's grey with the label "No storyline".

## 2. Type
- Interface: Inter, 13px base; 12px for labels and status; 14 to 16px for headings; 24px for a view title.
- Script: Courier Prime 12pt (16px at 100% zoom), line height exactly 16px, so 6 lines per inch at 96 dpi.
- Small section labels: 12px, weight 600, upper case, letter spacing 0.04em, `--muted`.
- Both fonts are bundled. Nothing is loaded from the network.

## 3. Shared pieces
- **Top bar** (about 52px): app mark, script name and "Saved" state, view switcher (Script, Outline, Title Page) as a segmented control in the centre, theme button, Export button (accent).
- **Buttons**: 32px high in toolbars, 36px for primary; radius 7 to 8px; secondary buttons have a `--line` border on `--chrome`.
- **Notices**: bottom-right, `--chrome` with `--line` border and soft shadow, never take focus.
- **Status bar** (about 28px): left, page and scene position, word count, script type and paper; right, key hints as small keycaps with the next element name.
- **Focus ring**: 2px `--accent`, visible on every control.

## 4. Screens
- **Script** (`design/Main.dc.html`, dark `Main-Dark`): element bar as a row of eight buttons, current one on `--soft` with `--accent` text; then bold, italic, underline; Find, zoom, Focus on the right. Left: scene navigator, 264px, scenes grouped under beats. Centre: the page, 816px wide at 100%, on `--bg`, with a soft shadow. Below the page: the scratchpad, collapsible. The page uses the column positions in the PRD: one character is 9.6px at 100%.
- **Outline** (`design/Cards.dc.html`): title "Outline" with the empty-beat count; controls for beat template, add beat, act breaks. Story shape strip in a bordered panel. Then one row per beat: left column with number and template label in small caps, the beat's own sentence, status chip, counts; right, scene cards in a grid, min 240px each. Empty beat: dashed slot with "Write this beat" (accent).
- **Title Page** (`design/Title.dc.html`): form on the left (max 380px), live page preview on the right.
- **Focus mode** (`design/Focus.dc.html`): only the page on `--bg`, and a pill at the bottom with element, page, and "Esc Exit focus".
- **Start screen**: not mocked. Centre column on `--bg`: app mark and name, two buttons (New script as accent, Open), then the recent list as plain rows with file name and folder. Keep it as quiet as the Title Page form.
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
