# Page One file format

This guide is for AI tools and scripts that edit a screenplay that Page One has open. Follow it and the
file opens in Page One with an empty "File notes" list. Page One applies your changes to the open
script by itself, while the writer keeps working.

## The file

- One script per file, plain text, UTF-8, with the extension `.fountain`.
- Keep the file's existing line endings (LF or CRLF). New files use LF.
- Paragraphs are separated by exactly one blank line.
- Change only the paragraphs you mean to change. Leave every other line byte-for-byte as it is.
- Write the whole file in one step (write in place, or write a temporary file and rename it over the script).

## Title page

The first lines, before the first blank line, are `Key: value` lines in this order:

- `Title:` the script's title
- `Credit:` the byline, for example `Written by`
- `Author:` the writer's name
- `Source:` what it is based on
- `Copyright:` the copyright line
- `Contact:` contact details; further lines are indented with a tab and belong to the same value

Unknown keys are kept as they are.

## Structure: acts and beats

- Act break: a line starting `# ` followed by the act title.
- Beat: a line starting `## ` followed by the beat name.
- The next paragraph may be the beat's description, a line starting `= `.
- The paragraph after that may be `[[beat: done]]`, which marks the beat done.

## Scenes

- A scene heading starts with `INT.`, `EXT.`, `EST.`, `INT./EXT.`, `INT/EXT` or `I/E`, in capitals, with a blank line before and after it.
- The next paragraph may be the scene's summary, a line starting `= `.
- The paragraph after that may be `[[storyline: Name]]`, which puts the scene in a storyline.
- The paragraph after that may be `[[fixed]]`, which means the writer has fixed the scene in place: it must not be moved to another position or beat. Its text may still be changed.
- The description, summary, and marker paragraphs are optional, and always in that order.

## Elements

- Action: any other paragraph.
- Character: a name in capitals on its own line, with a blank line before it and dialog directly after it. An extension such as `(V.O.)` or `(CONT'D)` may follow the name.
- Dialog: the lines directly after a character name, up to the next blank line.
- Parenthetical: a line inside dialog wrapped in round brackets, for example `(quietly)`.
- Transition: a line in capitals ending in `TO:`, with blank lines around it.
- Shot: an action line in capitals ending with `[[shot]]`.
- Text: an action line ending with `[[text]]`.
- Emphasis: `**bold**`, `*italic*`, `***bold italic***`, and `_underline_`. Write `\*`, `\_` or `\\` for a literal character.

## Forcing markers

Use a forcing marker only where the plain line would be read as a different element:

- `.` at the start forces a scene heading that does not start with `INT.` or `EXT.`, for example `.THE VOID`.
- `!` at the start forces action, for example an action line written in capitals.
- `@` at the start forces a character name that is not all capitals, for example `@McGee`.
- `>` at the start forces a transition that does not end in `TO:`, for example `> FADE OUT.`

## Paper size and scratchpad

One comment block at the very end of the file holds the paper size (`letter` or `a4`) and the writer's
scratchpad. Keep it last. Inside the scratchpad text, write `*/` as `*\/`.

```
/* page-one
paper: letter
scratchpad:
free text, any number of lines
*/
```

## What to avoid

These are kept but shown as plain lines, each with a file note: dual dialogue (`^`), lyrics (`~`),
centred text (`> <`), forced page breaks (`===`), scene numbers (`#1#`), sections of level 3 or deeper
(`###`), `= ` lines anywhere other than straight after a beat or scene heading, and comment blocks
other than the final `/* page-one` block. A short mixed-case line followed by text is read as action
and noted as a possible character name; write character names in capitals.

## Complete example

```fountain
Title: The Late Shift
Credit: Written by
Author: A. Writer
Source: Based on an idea
Copyright: (c) A. Writer
Contact:
	writer@example.com
	+00 0000 0000

# Act One

## Once upon a time

= Maya has rewritten page one forty times.

[[beat: done]]

INT. LAUNDROMAT - NIGHT

= Maya waits; Dev turns up late with a bag that clinks.

[[storyline: The bag]]

[[fixed]]

Rows of machines hum. One dryer thumps, **off balance**.

CLOSE ON THE BAG [[shot]]

DEV
You said *eleven*.

MAYA
(not looking up)
I said _eleven-ish_.

PAGE ONE, DRAFT 41 [[text]]

@McGee
Are you two closing up?

!SILENCE. The dryer stops.

CUT TO:

.THE NIGHT BUS

Dev counts the stops.

> FADE OUT.

/* page-one
paper: letter
scratchpad:
What's in the bag? Write *\/ for a comment end.
*/
```
