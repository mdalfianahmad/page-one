// The release workflow (US-001-AC2, US-002-AC2) and its non-negotiables. These assert the file; that it
// works is shown by its pull-request dry run on the macOS and Windows runners (CI run URL in the PR).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(__dirname, '../../..');
const wf = readFileSync(resolve(root, '.github/workflows/release.yml'), 'utf8');

/** The text of one job: from `  <id>:` to the next job at the same indent. */
function job(id: string): string {
  const lines = wf.split('\n');
  const start = lines.findIndex((l) => l === `  ${id}:`);
  if (start < 0) throw new Error(`no job ${id}`);
  const end = lines.findIndex((l, i) => i > start && /^ {2}\S/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/** The steps of a job whose `if:` mentions macOS or Windows. */
const stepsFor = (os: 'macOS' | 'Windows') =>
  job('bundle')
    .split(/\n {6}- /)
    .filter((s) => s.includes(`runner.os == '${os}'`))
    .join('\n');

test('US-001-AC2: on the Apple silicon macOS runner the release build produces a .dmg and the built app passes the self-test', () => {
  const bundle = job('bundle');
  expect(bundle).toMatch(/os: macos-\S+\n\s+target: aarch64-apple-darwin\n\s+bundles: app,dmg/);
  expect(bundle).toMatch(/test "\$\(uname -m\)" = arm64/);
  const mac = stepsFor('macOS');
  expect(mac).toMatch(/ls src-tauri\/target\/aarch64-apple-darwin\/release\/bundle\/dmg\/\*\.dmg/);
  expect(mac).toMatch(/"\$bin" --self-test "\$RESULT"/);
  expect(mac).toMatch(/node src-tauri\/scripts\/selftest-verify\.mjs pass "\$code" "\$RESULT"/);
});

test('US-002-AC2: on the Windows runner the installer is built, installs silently, and the installed app passes the self-test', () => {
  const bundle = job('bundle');
  expect(bundle).toMatch(/os: windows-\S+\n\s+target: x86_64-pc-windows-msvc\n\s+bundles: nsis/);
  const win = stepsFor('Windows');
  // NSIS silent install, waited for, and its exit code checked.
  expect(win).toMatch(/Start-Process -FilePath \$setup -ArgumentList '\/S' -Wait -PassThru/);
  expect(win).toMatch(/if \(\$p\.ExitCode -ne 0\)/);
  // The self-test runs the installed copy, not the build output.
  expect(win).toMatch(/\$env:LOCALAPPDATA/);
  expect(win).toMatch(/& \$exe\.FullName '--self-test' \$result \| Out-Null/);
  expect(win).toMatch(/node src-tauri\/scripts\/selftest-verify\.mjs pass \$code \$result/);
});

test('release: the signing key comes only from the two secrets and is never printed', () => {
  const secrets = [...wf.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]);
  expect(new Set(secrets)).toEqual(new Set(['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', 'GITHUB_TOKEN']));
  // Only as environment variables of the build step, never echoed or written to a file.
  for (const line of wf.split('\n').filter((l) => /TAURI_SIGNING_PRIVATE_KEY/.test(l) && !l.trim().startsWith('#'))) {
    expect(line).toMatch(/^\s+TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)?: \$\{\{ (secrets\.TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)?|'') \}\}$|^\s+TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)?: \$\{\{ github\.event_name == 'pull_request' && '' \|\| secrets\.TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)? \}\}$/);
  }
  expect(wf).not.toMatch(/echo[^\n]*TAURI_SIGNING|>\s*[^\n]*\.key\b|set -x/);
});

test('release: a version change on main (or a version tag) releases automatically; nothing else does', () => {
  // Triggers: pushes to main that touch package.json, and version tags for manual use; pull requests dry-run.
  expect(wf).toMatch(/push:\n\s+branches:\n\s+- main\n[\s\S]*?paths:\n\s+- 'package\.json'\n\s+tags:\n\s+- 'v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+'/);
  const version = job('version');
  expect(version).toMatch(/if: github\.event_name == 'push'/);
  // The version is compared with the commit before the push; unchanged, or an existing tag, means no release.
  expect(version).toMatch(/BEFORE: \$\{\{ github\.event\.before \}\}/);
  expect(version).toMatch(/git show "\$prev:package\.json"/);
  expect(version).toMatch(/if \[ "\$before_version" = "\$version" \]; then[\s\S]*?release=false/);
  expect(version).toMatch(/git ls-remote --exit-code --tags origin "refs\/tags\/\$tag"[\s\S]*?release=false/);
  expect(version).toMatch(/echo "release=\$release"/);
  expect(version).not.toMatch(/secrets\./);
  // A release first runs the full CI (calls ci.yml), including the app build and self-test.
  expect(job('ci')).toMatch(/uses: \.\/\.github\/workflows\/ci\.yml/);
  expect(job('ci')).toMatch(/if: github\.event_name == 'push' && needs\.version\.outputs\.release == 'true'/);
  expect(job('bundle')).toMatch(/needs: \[version, ci\]/);
  expect(job('bundle')).toMatch(/github\.event_name == 'push' && needs\.version\.outputs\.release == 'true' && needs\.ci\.result == 'success'/);
  // Pull requests build unsigned, without updater artifacts, and upload nothing.
  expect(job('bundle')).toMatch(/--config src-tauri\/tauri\.ci\.conf\.json/);
  expect(wf).not.toContain('[skip ci]');
});

test('release: only after every job passed, the tag and a PUBLISHED latest release are created, once per version', () => {
  const publish = job('publish');
  // Needs the bundle job (which needs CI) and no status override, so any failure skips it: nothing tagged or published.
  expect(publish).toMatch(/needs: \[version, bundle\]/);
  expect(publish).toMatch(/if: github\.event_name == 'push' && needs\.version\.outputs\.release == 'true'\n/);
  expect(publish).not.toMatch(/always\(\)|!cancelled\(\)|failure\(\)/);
  // The tag is made here, on the tested commit, as part of a published release marked latest.
  expect(publish).toMatch(/gh release create "\$TAG" --repo "\$GITHUB_REPOSITORY" --target "\$GITHUB_SHA" --latest/);
  expect(wf).not.toMatch(/--draft(?!=false)|draft: true|git tag |git push/);
  // A re-run finds the existing release: published means done, a leftover draft is finished, never a second release.
  expect(publish).toMatch(/gh release view "\$TAG"/);
  expect(publish).toMatch(/already published; nothing to do\."\n\s+exit 0/);
  expect(publish).toMatch(/gh release edit "\$TAG" --repo "\$GITHUB_REPOSITORY" --draft=false --latest/);
  expect(publish).toMatch(/concurrency:\n\s+group: release-publish-\$\{\{ needs\.version\.outputs\.tag \}\}\n\s+cancel-in-progress: false/);
  // Only this job may write, and only contents.
  expect(publish).toMatch(/permissions:\n\s+contents: write\n/);
  expect(wf.match(/contents: write/g)).toHaveLength(1);
  expect(wf).toMatch(/^permissions:\n {2}contents: read\n/m);
  expect(wf).not.toMatch(/write-all|packages: write|actions: write/);
  // Pushes are never cancelled by a newer push; pull request dry runs are.
  expect(wf).toMatch(/group: release-\$\{\{ github\.event_name == 'pull_request' && github\.ref \|\| github\.sha \}\}\n\s+cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
});

test('release: the version job releases only when the version changed and its tag does not exist', () => {
  // Run the job's own script in a scratch repository with an origin, as on the runner.
  const m = /id: decide\n[\s\S]*?run: \|\n([\s\S]*?)\n\n {2}ci:/.exec(wf);
  expect(m).not.toBeNull();
  const script = m![1]!.replace(/^ {10}/gm, '');
  const dir = mkdtempSync(join(tmpdir(), 'release-version-'));
  const origin = join(dir, 'origin.git');
  const work = join(dir, 'work');
  const quiet = { encoding: 'utf8' as const, stdio: 'pipe' as const };
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { ...quiet, cwd: work }).trim();
  execFileSync('git', ['init', '-q', '--bare', origin], quiet);
  execFileSync('git', ['init', '-q', '-b', 'main', work], quiet);
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('remote', 'add', 'origin', origin);
  const commit = (version: string, extra = '') => {
    writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'page-one', version, extra }, null, 2));
    git('add', '.');
    git('commit', '-q', '-m', `v ${version} ${extra}`);
    git('push', '-q', 'origin', 'HEAD:main');
    return git('rev-parse', 'HEAD');
  };
  const decide = (before: string, refType = 'branch', refName = 'main') => {
    const out = join(dir, 'out');
    writeFileSync(out, '');
    execFileSync('bash', ['-e', '-c', script], {
      cwd: work,
      env: { ...process.env, BEFORE: before, GITHUB_REF_TYPE: refType, GITHUB_REF_NAME: refName, GITHUB_OUTPUT: out },
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    return Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split('=')));
  };
  const first = commit('1.0.0');
  const same = commit('1.0.0', 'dependency bump');
  expect(decide(first)).toEqual({ release: 'false', version: '1.0.0', tag: 'v1.0.0' });
  const bumped = commit('1.1.0');
  expect(decide(same)).toEqual({ release: 'true', version: '1.1.0', tag: 'v1.1.0' });
  // A new-branch push (all zeros) falls back to the parent commit.
  expect(decide('0'.repeat(40))).toEqual({ release: 'true', version: '1.1.0', tag: 'v1.1.0' });
  // The tag already exists (released before, or pushed by hand): nothing to do.
  git('tag', 'v1.1.0', bumped);
  git('push', '-q', 'origin', 'v1.1.0');
  expect(decide(same).release).toBe('false');
  // Manual route: a matching tag releases; a mismatched tag or a malformed version fails the job.
  expect(decide(same, 'tag', 'v1.1.0')).toEqual({ release: 'true', version: '1.1.0', tag: 'v1.1.0' });
  expect(() => decide(same, 'tag', 'v9.9.9')).toThrow();
  commit('1.2');
  expect(() => decide(bumped)).toThrow();
});

test('release: latest.json lists darwin-aarch64 and windows-x86_64 with signatures and release URLs', () => {
  // Run the workflow's own script on a fake set of signed artifacts.
  const m = /cat > "\$RUNNER_TEMP\/latest\.mjs" <<'EOF'\n([\s\S]*?)\n\s*EOF\n/.exec(wf);
  expect(m).not.toBeNull();
  const script = m![1]!.replace(/^ {10}/gm, '');
  const dir = mkdtempSync(join(tmpdir(), 'latest-'));
  const assets = join(dir, 'assets');
  mkdirSync(assets);
  writeFileSync(join(assets, 'page-one_0.0.2_aarch64.app.tar.gz'), 'x');
  writeFileSync(join(assets, 'page-one_0.0.2_aarch64.app.tar.gz.sig'), 'MAC-SIG\n');
  writeFileSync(join(assets, 'page-one_0.0.2_x64-setup.exe'), 'x');
  writeFileSync(join(assets, 'page-one_0.0.2_x64-setup.exe.sig'), 'WIN-SIG\n');
  writeFileSync(join(dir, 'latest.mjs'), script);
  execFileSync(process.execPath, [join(dir, 'latest.mjs')], {
    cwd: dir,
    env: { ...process.env, VERSION: '0.0.2', TAG: 'v0.0.2', REPO: 'mdalfianahmad/page-one', ASSETS: assets, PUB_DATE: '2031-01-02T03:04:05Z' },
  });
  const latest = JSON.parse(readFileSync(join(assets, 'latest.json'), 'utf8'));
  const base = 'https://github.com/mdalfianahmad/page-one/releases/download/v0.0.2';
  expect(latest).toEqual({
    version: '0.0.2',
    notes: 'Page One 0.0.2',
    pub_date: '2031-01-02T03:04:05Z',
    platforms: {
      'darwin-aarch64': { signature: 'MAC-SIG', url: `${base}/page-one_0.0.2_aarch64.app.tar.gz` },
      'windows-x86_64': { signature: 'WIN-SIG', url: `${base}/page-one_0.0.2_x64-setup.exe` },
    },
  });
});

test('release: the version must be three numbers, and a pushed tag must match it', () => {
  const version = job('version');
  expect(version).toMatch(/node -p "require\('\.\/package\.json'\)\.version"/);
  expect(version).toMatch(/is not three numbers"; exit 1/);
  expect(version).toMatch(/\[ "v\$version" = "\$GITHUB_REF_NAME" \]/);
  expect(version).toMatch(/echo "tag=\$tag"/);
});
