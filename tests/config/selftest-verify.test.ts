// The CI step that judges a self-test run: the exit code AND the result file must agree.
import { expect, test } from 'vitest';
// @ts-expect-error plain ESM script without type declarations
import { verify } from '../../src-tauri/scripts/selftest-verify.mjs';

const file = (results: { name: string; pass: boolean; detail: string }[]) => JSON.stringify({ results });
const allPass = file([
  { name: 'force-fail', pass: true, detail: '' },
  { name: 'registries', pass: true, detail: '{}' },
]);
const forced = file([
  { name: 'force-fail', pass: false, detail: 'Failing on purpose (--self-test-fail)' },
  { name: 'registries', pass: true, detail: '{}' },
]);

test('US-095-AC1: a normal run passes only with exit 0, a result file, and every check passed', () => {
  expect(verify('pass', 0, allPass)).toEqual({ ok: true, message: expect.stringContaining('2 checks passed') });
  expect(verify('pass', 1, allPass).ok).toBe(false);
  expect(verify('pass', 0, forced).ok).toBe(false);
  expect(verify('pass', 0, file([])).ok).toBe(false);
  expect(verify('pass', 0, null).ok).toBe(false);
  expect(verify('pass', 0, '{not json').ok).toBe(false);
});

test('US-095-AC2: the --self-test-fail run passes CI only if the app exited non-zero because force-fail failed', () => {
  expect(verify('fail', 1, forced).ok).toBe(true);
  // A self-test that cannot fail is caught: exit 0 with --self-test-fail fails the CI step.
  expect(verify('fail', 0, forced).ok).toBe(false);
  // A crash (non-zero, no file) is not mistaken for the intended failure.
  expect(verify('fail', 1, null).ok).toBe(false);
  // Non-zero for some other reason, with force-fail passing, is not the intended failure either.
  expect(verify('fail', 1, allPass).ok).toBe(false);
});
