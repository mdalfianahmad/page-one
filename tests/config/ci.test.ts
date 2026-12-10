// US-095-AC4: CI builds the app and runs the self-test on the macOS (Apple silicon) and Windows
// runners for every pull request that changes the native shell, the core, the self-test, or the
// manifests, and for every release build (a release workflow calls this one).
// These assert the workflow file; the run itself is evidence only from a CI run URL.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const ci = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8');

/** The text of one job: from `  <id>:` to the next job at the same indent. */
function job(id: string): string {
  const lines = ci.split('\n');
  const start = lines.findIndex((l) => l === `  ${id}:`);
  if (start < 0) throw new Error(`no job ${id}`);
  const end = lines.findIndex((l, i) => i > start && /^ {2}\S/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/** The path pattern the `changes` job greps the pull request's changed files with. */
function appPathPattern(): RegExp {
  const m = /grep -E -q '([^']+)'/.exec(job('changes'));
  if (!m) throw new Error('no path pattern in the changes job');
  return new RegExp(m[1]!);
}

test('US-095-AC4: a pull request touching the shell, core, self-test, or manifests runs the app jobs; others do not', () => {
  const pattern = appPathPattern();
  for (const p of [
    'src-tauri/src/lib.rs',
    'src-tauri/crates/fileio/src/lib.rs',
    'src/core/constants.ts',
    'src/selftest/checks/force-fail.ts',
    'src/platform/tauri/index.ts',
    'package.json',
    'package-lock.json',
    'src-tauri/Cargo.lock',
  ]) {
    expect(pattern.test(p), p).toBe(true);
  }
  for (const p of ['src/ui/notices/NoticeRegion.tsx', 'src/views/editor/index.tsx', 'tests/ui/notices.test.tsx', 'README.md', 'design/icon.svg']) {
    expect(pattern.test(p), p).toBe(false);
  }
  // The workflow-level filter must not hide those paths from CI altogether.
  const ignored = [...ci.matchAll(/^ {6}- '([^']+)'$/gm)].map((m) => m[1]!);
  for (const p of ignored) expect(p.startsWith('src') || p.includes('package')).toBe(false);
  // Anything that is not a pull request (push to main, a calling release workflow) always runs them.
  expect(job('changes')).toMatch(/if \[ "\$EVENT" != "pull_request" \]; then echo "app=true"/);
  expect(ci).toMatch(/^ {2}workflow_call:/m);
});

test('US-095-AC4: the app is built and self-tested on Apple silicon macOS and on Windows x64', () => {
  const app = job('app');
  expect(app).toMatch(/if: needs\.changes\.outputs\.app == 'true'/);
  expect(app).toMatch(/os: macos-\S+\n\s+target: aarch64-apple-darwin/);
  expect(app).toMatch(/os: windows-\S+\n\s+target: x86_64-pc-windows-msvc/);
  // The runner really is Apple silicon; a wrong label fails instead of testing Intel.
  expect(app).toMatch(/test "\$\(uname -m\)" = arm64/);
  // No Intel or universal macOS build anywhere.
  expect(ci).not.toMatch(/x86_64-apple-darwin|universal-apple-darwin/);
  expect(app).toMatch(/npx tauri build --ci --target \$\{\{ matrix\.target \}\}/);
});

test('US-095-AC4: the self-test runs once expecting success and once with --self-test-fail expecting failure', () => {
  const app = job('app');
  const passRuns = app.match(/--self-test "\$RESULT"(?! --self-test-fail)/g) ?? [];
  const failRuns = app.match(/--self-test "\$RESULT" --self-test-fail/g) ?? [];
  // One of each per operating system (macOS in bash, Windows in PowerShell).
  const winPass = app.match(/& \$exe '--self-test' \$result \| Out-Null/g) ?? [];
  const winFail = app.match(/& \$exe '--self-test' \$result '--self-test-fail' \| Out-Null/g) ?? [];
  expect([passRuns.length, winPass.length, failRuns.length, winFail.length]).toEqual([1, 1, 1, 1]);
  // The pass run requires exit 0 and every check passed; the fail run requires a non-zero exit and the forced check.
  expect(app).toMatch(/selftest-verify\.mjs pass/);
  expect(app).toMatch(/selftest-verify\.mjs fail/);
});

test('US-095-AC4: native crate tests run on Linux, macOS, and Windows', () => {
  const native = job('native');
  expect(native).toMatch(/if: needs\.changes\.outputs\.app == 'true'/);
  for (const os of ['ubuntu-', 'macos-', 'windows-']) expect(native).toContain(`- ${os}`);
  expect(native).toMatch(/cargo test --manifest-path src-tauri\/Cargo\.toml -p fileio -p launch/);
});
