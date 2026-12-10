// The S1 non-negotiables for the app and bundle configuration, the capabilities, and the native crates.
// Values are the ones the brief fixes; key names were checked against the Tauri 2.13 config schema.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const conf = JSON.parse(read('src-tauri/tauri.conf.json'));

test('config: identifier, version source, and the main window', () => {
  expect(conf.identifier).toBe('com.mdalfianahmad.pageone');
  expect(conf.version).toBe('../package.json');
  const [win] = conf.app.windows;
  expect(conf.app.windows).toHaveLength(1);
  expect(win).toMatchObject({ label: 'main', fullscreen: false, minWidth: 1024, minHeight: 640 });
  expect(win.width).toBeGreaterThanOrEqual(1024);
  expect(win.height).toBeGreaterThanOrEqual(640);
});

test('config: macOS 12 minimum, ad-hoc signing, Apple silicon only', () => {
  expect(conf.bundle.macOS.minimumSystemVersion).toBe('12.0');
  expect(conf.bundle.macOS.signingIdentity).toBe('-');
  for (const f of ['src-tauri/tauri.conf.json', '.github/workflows/ci.yml']) {
    expect(read(f)).not.toMatch(/x86_64-apple-darwin|universal-apple-darwin/);
  }
});

test('config: Windows NSIS installer, current user, WebView2 download bootstrapper', () => {
  expect(conf.bundle.targets).toContain('nsis');
  expect(conf.bundle.windows.nsis.installMode).toBe('currentUser');
  expect(conf.bundle.windows.webviewInstallMode.type).toBe('downloadBootstrapper');
});

test('config: .fountain files open with the app', () => {
  const assoc = conf.bundle.fileAssociations.find((a: { ext: string[] }) => a.ext.includes('fountain'));
  expect(assoc).toBeDefined();
  expect(assoc.role).toBe('Editor');
});

test('config: updater endpoint, artifacts, passive Windows install, and a public (not private) key', () => {
  expect(conf.plugins.updater.endpoints).toEqual(['https://github.com/mdalfianahmad/page-one/releases/latest/download/latest.json']);
  expect(conf.bundle.createUpdaterArtifacts).toBe(true);
  expect(conf.plugins.updater.windows.installMode).toBe('passive');
  const decoded = Buffer.from(conf.plugins.updater.pubkey, 'base64').toString('utf8');
  expect(decoded).toMatch(/^untrusted comment: minisign public key/);
  // The CI override only turns updater artifacts off (no signing key in pull request builds).
  expect(JSON.parse(read('src-tauri/tauri.ci.conf.json'))).toEqual({ bundle: { createUpdaterArtifacts: false } });
});

test('config: no private key or password is committed under src-tauri', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      if (n === 'target' || n === 'gen' || n === 'icons') return [];
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  for (const f of walk(resolve(root, 'src-tauri'))) {
    const text = readFileSync(f, 'utf8');
    expect(text, f).not.toMatch(/secret key|PRIVATE KEY|TAURI_SIGNING_PRIVATE_KEY_PASSWORD\s*[:=]\s*\S/);
  }
});

test('config: the content security policy allows no remote scripts or frames', () => {
  const csp: string = conf.app.security.csp;
  const directives = Object.fromEntries(
    csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k!, v]),
  ) as Record<string, string[]>;
  expect(directives['default-src']).toEqual(["'self'"]);
  expect(directives['script-src']).toEqual(["'self'"]);
  expect(directives['frame-src']).toEqual(["'none'"]);
  expect(directives['object-src']).toEqual(["'none'"]);
  // The only non-self network source is Tauri's own IPC host on Windows.
  const remote = csp.match(/https?:\/\/[^\s;]+/g) ?? [];
  expect(remote).toEqual(['http://ipc.localhost']);
});

test('config: the webview is granted no file-system permission', () => {
  const capDir = resolve(root, 'src-tauri/capabilities');
  for (const f of readdirSync(capDir)) {
    const cap = JSON.parse(readFileSync(join(capDir, f), 'utf8'));
    for (const p of cap.permissions as (string | { identifier: string })[]) {
      const id = typeof p === 'string' ? p : p.identifier;
      expect(id, f).not.toMatch(/^(fs|shell|opener|http):/);
      expect(id, f).not.toMatch(/^core:path/);
    }
  }
  expect(read('src-tauri/Cargo.toml')).not.toMatch(/tauri-plugin-(fs|shell|http)/);
  expect(conf.app.security.assetProtocol?.enable ?? false).toBe(false);
});

test('config: the native file module and launch crate have no Tauri dependency', () => {
  for (const crate of ['fileio', 'launch']) {
    expect(read(`src-tauri/crates/${crate}/Cargo.toml`)).not.toMatch(/tauri/);
  }
});

test('config: every native command in CONTRACTS.md is defined and registered', () => {
  const contracts = read('CONTRACTS.md');
  const section = contracts.slice(contracts.indexOf('## 5. Native commands'), contracts.indexOf('## 6.'));
  const names = [...section.matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]!);
  expect(names.length).toBeGreaterThanOrEqual(28);
  const commands = read('src-tauri/src/commands.rs');
  const lib = read('src-tauri/src/lib.rs');
  for (const n of names) {
    expect(commands, n).toMatch(new RegExp(`#\\[tauri::command\\]\\npub (async )?fn ${n}\\(`));
    expect(lib, n).toContain(`commands::${n},`);
  }
});

test('config: the icon set comes from design/icon.svg and covers both platforms', () => {
  for (const icon of conf.bundle.icon as string[]) expect(statSync(resolve(root, 'src-tauri', icon)).size).toBeGreaterThan(0);
  expect(conf.bundle.icon).toEqual(expect.arrayContaining(['icons/icon.icns', 'icons/icon.ico']));
});
