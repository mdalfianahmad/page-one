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

test('release: a tag builds, then creates a DRAFT release; pull requests never publish', () => {
  const publish = job('publish');
  expect(publish).toMatch(/if: github\.event_name == 'push'/);
  expect(publish).toMatch(/gh release create "\$TAG" --draft/);
  expect(wf).not.toMatch(/--draft=false|draft: false|gh release edit|--latest\b|make_latest/);
  expect(wf).toMatch(/tags:\n\s+- 'v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+'/);
  // A release build first runs the full CI (calls ci.yml), including the app build and self-test.
  expect(job('ci')).toMatch(/uses: \.\/\.github\/workflows\/ci\.yml/);
  expect(job('bundle')).toMatch(/needs: ci/);
  // Pull requests build unsigned, without updater artifacts, and upload nothing.
  expect(job('bundle')).toMatch(/--config src-tauri\/tauri\.ci\.conf\.json/);
  expect(wf).not.toContain('[skip ci]');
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

test('release: the tag must match the app version and be three numbers', () => {
  expect(wf).toMatch(/node -p "require\('\.\/package\.json'\)\.version"/);
  expect(wf).toMatch(/\[ "v\$version" = "\$GITHUB_REF_NAME" \]/);
});
