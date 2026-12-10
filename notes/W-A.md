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
