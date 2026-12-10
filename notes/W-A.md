# W-A · Fountain reader and writer

## Plan (written before code)
Criteria in order: US-098-AC1..AC11 (reader), then US-072-AC1..AC4 (writer, round trip).
Files: `src/core/fountain/{index,decode,lines,emphasis,reader,writer,meta}.ts`, `src/selftest/checks/fountain.ts`,
`tests/core/fountain/{reader,roundtrip,property,perf}.test.ts`.
Tests per criterion:
- AC1 title page keys, order, indented multi-line Contact (late-shift).
- AC2 act, beat, description, done marker, with and without description.
- AC3 every heading prefix in any case, forced `.`, blank-line rule, summary and storyline.
- AC4 character with extension, `@` forced, dialog and parenthetical until blank line.
- AC5 `TO:` transition, forced `>`, `> x <` is not a transition.
- AC6 action, `!` forcing, `[[shot]]`, `[[text]]`.
- AC7 bold, italic, bold italic, underline, backslash escapes.
- AC8 page-one comment block: paper, scratchpad, `*\/`; other comment kept raw.
- AC9 each unsupported feature kept raw with a file note (line, reason).
- AC10 mixed-case name read as action with note.
- AC11 1,000 seeded strings, empty, blank-only, CRLF, invalid UTF-8 -> EncodingError.
- US-072-AC1 late-shift: edit one action, only its bytes differ.
- US-072-AC2 messy-ai: edit one paragraph, every other line identical.
- US-072-AC3 no edit: bytes and file mtime unchanged (real temp file in Node).
- US-072-AC4 each element type, incl. forced `@ . ! >`, shot, text, saves and reopens as the same type.
- Non-negotiables: 1,000 seeded inputs `write(read(x)) === x`; builder docs `read(write(doc))`; feature-120 < 200 ms.

## Test-first evidence
Stub `read`/`write` throwing "not implemented", before any implementation:
`npx vitest run tests/core/fountain` -> `Test Files 2 failed (2)`, `Tests 19 failed (19)`; every test named
US-098-AC1..AC11 and US-072-AC1..AC4 failed with `Error: not implemented`.

## Handoff
- `src/core/fountain/index.ts` exports `read(text | bytes)` and `write(doc)` per CONTRACTS.md §2. `read` never throws (a last-resort catch keeps the whole input as one raw block).
- Every input byte lands in one place: the head (BOM, title page, leading blank lines), a block's `src` (incl. trailing blank lines), or the closing `/* page-one` block. `write(read(x)) === x`.
- Head and closing block bytes are not in the model; `meta.ts` keeps them in a WeakMap keyed by the Doc and by its `titlePage` array, used only while `titlePage` / `paper` / `scratchpad` are unchanged. Editors must keep the `titlePage` array (or the Doc object) when nothing on the title page changed, or the title page is rewritten canonically.
- Editing a block: remove its `src`. Only that block's bytes change. Each `src` remembers the id of the block after it, so a deletion or insertion gets a separating line ending added.
- Dialog: one block per line. Action: one block per paragraph, lines joined with `\n`.
- Canonical forcing: `@` character, `.` heading, `>` transition, `!` action (always for an upper-case first line, per US-072-AC4).
- Emphasis escapes: `\*`, `\_`, and `\\` are literal; the writer escapes all three.
- File notes (`doc.diagnostics`) reasons are in `classify.ts` `REASON`.
- Self-test check `fountain-round-trip` (src/selftest/checks/fountain.ts) round-trips a CRLF sample in the real engine.
- Not done here: opening/saving files, the editor, layout. US-072-AC3's "modification time unchanged" in the app depends on the save path writing only on change (W-C scheduler, later sessions).
