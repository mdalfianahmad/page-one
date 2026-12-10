# W-B · Page layout engine — handoff

Plan (written before code): US-040 first (wrap by code points at the column table, long-word break, blank-line rules; tests in `tests/core/layout/standard.test.ts`), then US-041 (52/56 lines, every break rule incl. chains, page numbers, incremental re-layout, 120-page timing; tests in `tests/core/layout/pagebreaks.test.ts`), then golden files and the self-test check. Files: `src/core/layout/{wrap,elements,paginate,index}.ts`.

- `layout(doc, {paper})` in `src/core/layout/index.ts` follows CONTRACTS.md exactly. Extra exports: `relayout(previous, doc, {paper}, fromBlock)`, `pageNumberLabel(page)` (`null` on page 1, else `{text: '2.', col: 73}` ending at column 75), `COLUMNS`.
- `relayout` needs `doc.blocks[0..fromBlock)` to be the same unchanged blocks as when `previous` was made; its bookkeeping lives in a WeakMap beside the result, so the JSON of `pages` is unchanged. Any other input falls back to a full layout.
- Golden layouts of builder-made documents: `tests/golden/layout/*.json` (page count, first lines, SHA-256 with `blockId` removed); the generator is `tests/core/layout/golden.ts` (`seededScript`, `goldenHash`).
- Self-test check `layout-engine` (`src/selftest/checks/layout.ts`) runs wrap, a dialog split, page numbers and an incremental re-layout in the real webview.
- Decisions without the owner: (1) a break between two elements of one speech (dialog, then a parenthetical or dialog) also adds `(MORE)` / `(CONT'D)`; (2) when no break on a page satisfies the rules (e.g. a run of shots or headings), the page is filled as far as it fits; (3) an empty document is one page with no lines; (4) a character cue followed by an action is kept with that action's first line.
- Deferred to S3: `US-040-AC4` and `US-041-AC4` (fixture golden hashes in Node, WebKit, Chromium and the self-test).
- Not verified in a real browser engine or the built app here: the self-test check runs only on the CI macOS/Windows runners.
