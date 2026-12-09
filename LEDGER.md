# Build ledger

Regenerated from `python3 scripts/coverage_check.py PRD.md tests src src-tauri` by S0, S3, and S13, and whenever the owner asks "are we done?". Never maintained by hand.

Checksum after S0: 12/283 automated criteria covered, 271 uncovered. 21 manual checks tracked in `MANUAL.md`.

## Covered
- `US-093-AC1` → `tests/platform/log.test.ts:30`
- `US-093-AC2` → `tests/platform/log.test.ts:54`
- `US-093-AC3` → `tests/platform/log.test.ts:73`
- `US-093-AC4` → `tests/commands/help.test.ts:6`
- `US-094-AC1` → `tests/ui/notices.test.tsx:21`
- `US-094-AC2` → `tests/ui/notices.test.tsx:36`
- `US-094-AC3` → `tests/ui/notices.test.tsx:53`
- `US-094-AC4` → `tests/e2e/foundation.spec.ts:25`
- `US-095-AC3` → `tests/selftest/registry.test.ts:8`
- `US-095-AC5` → `tests/compat/compat.test.ts:14`
- `US-090-AC1` → `tests/settings/store.test.ts:24`
- `US-090-AC2` → `tests/settings/store.test.ts:48`

## Open items
- 271 automated criteria: every story outside Foundation services, plus US-095-AC1, US-095-AC2, US-095-AC4 (built-app self-test, S1).

## Retired
- none
