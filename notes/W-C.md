# W-C · Sync logic — handoff

## Plan (written before code)
Criteria in order: US-097-AC1..AC6 (merge3), AC7..AC8 (save scheduler), AC9..AC10 (change detector + sha256Hex), AC11 (snapshot policy), AC12 (recovery name).
Files: `src/core/sync/{index,paragraphs,lcs,merge,scheduler,detector,snapshots,recovery,sha256}.ts`; tests in `tests/core/sync/{merge,scheduler,detector,snapshots,recovery,purity}.test.ts` (property test seed 97, fake clock from `src/platform/fake/clock`).
Test-first record: all tests written against a throwing stub `src/core/sync/index.ts`; run `npx vitest run tests/core/sync` gave `Tests 32 failed | 2 passed (34)` (the 2 passes were the purity scans, which hold for a stub too). Every AC1..AC12 test failed. One AC8 flush test was added in self-review; shown red against the earlier flush code, then green.

## Handoff (what exists now)
- `src/core/sync` exports exactly the CONTRACTS.md W-C surface: `merge3`, `createSaveScheduler`, `createChangeDetector`, `snapshotDue`, `snapshotsToPrune`, `recoveryFileName`, `sha256Hex`.
- `merge3`: theirs = file on disk, ours = app text. Line ending style is taken from theirs (then base, then ours); paragraphs taken from theirs are emitted byte-for-byte, ours' are converted. Conflict text is our paragraph's exact bytes, blank lines after it included.
- `sha256Hex` is plain TypeScript (no `crypto.subtle`), so no new browser API was added.
- Scheduler: a failed save leaves the content dirty (next change or `flush` saves again); it does not run the 10 s retry (`SAVE_RETRY_MS` belongs to the saving feature, not US-097).
- Detector: read errors are swallowed (no apply); the caller's `read` should log them.
- `snapshotDue(null, now)` is true (no snapshot yet). `recoveryFileName` strips the final extension and compares names without case.
- Not verified in a real browser engine or the built app: this is pure logic, unit-tested in Node only.
