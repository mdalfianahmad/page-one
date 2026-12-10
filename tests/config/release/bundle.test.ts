// Bundle configuration criteria. "Built configuration": tauri.conf.json, and that file merged with the
// pull request override (tauri.ci.conf.json) that CI builds with; both must satisfy each criterion.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Tauri merges --config overrides with JSON Merge Patch (RFC 7396). */
function mergePatch(target: unknown, patch: unknown): unknown {
  if (!isObj(patch)) return patch;
  const out: Obj = isObj(target) ? { ...target } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = mergePatch(out[k], v);
  }
  return out;
}
const base = JSON.parse(read('src-tauri/tauri.conf.json'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- parsed JSON configuration
type Conf = any;
const builds: [string, Conf][] = [
  ['release', base],
  ['ci', mergePatch(base, JSON.parse(read('src-tauri/tauri.ci.conf.json')))],
];
const release = read('.github/workflows/release.yml');
const ci = read('.github/workflows/ci.yml');

test('US-001-AC1: macOS builds target aarch64-apple-darwin only, minimum macOS 12.0, ad-hoc signing', () => {
  for (const [name, conf] of builds) {
    expect(conf.bundle.macOS.minimumSystemVersion, name).toBe('12.0');
    expect(conf.bundle.macOS.signingIdentity, name).toBe('-');
  }
  // The target is chosen by the build command: every macOS build names aarch64-apple-darwin and nothing else.
  const macTargets = [...`${release}\n${ci}`.matchAll(/target: (\S+-apple-darwin)/g)].map((m) => m[1]);
  expect(macTargets.length).toBeGreaterThanOrEqual(2);
  expect(new Set(macTargets)).toEqual(new Set(['aarch64-apple-darwin']));
  for (const text of [release, ci, read('src-tauri/tauri.conf.json')]) {
    expect(text).not.toMatch(/x86_64-apple-darwin|universal-apple-darwin|darwin-x86_64/);
  }
});

test('US-002-AC1: an x64 NSIS installer, current-user mode, WebView2 download bootstrapper, .fountain association', () => {
  for (const [name, conf] of builds) {
    expect(conf.bundle.targets, name).toContain('nsis');
    expect(conf.bundle.windows.nsis.installMode, name).toBe('currentUser');
    expect(conf.bundle.windows.webviewInstallMode.type, name).toBe('downloadBootstrapper');
    const assoc = conf.bundle.fileAssociations.find((a: { ext: string[] }) => a.ext.includes('fountain'));
    expect(assoc, name).toBeDefined();
  }
  const winTargets = [...release.matchAll(/target: (\S+-pc-windows-\S+)/g)].map((m) => m[1]);
  expect(winTargets).toEqual(['x86_64-pc-windows-msvc']);
  expect(release).toMatch(/target: x86_64-pc-windows-msvc\n\s+bundles: nsis\n/);
  expect(release).not.toMatch(/aarch64-pc-windows|i686-pc-windows|--bundles msi/);
});

test('US-006-AC7: the Windows updater installs in passive mode', () => {
  for (const [name, conf] of builds) expect(conf.plugins.updater.windows.installMode, name).toBe('passive');
});

/** Everything that could install something that keeps running or starts on its own. */
function backgroundEntries(conf: Conf): string[] {
  const found: string[] = [];
  const text = JSON.stringify(conf);
  if (/autostart|launchagent|launchdaemon|login.?item|service|scheduled.?task|schtasks|startup/i.test(text)) found.push('config mentions autostart, service, or login item');
  if (conf.bundle.externalBin?.length) found.push('externalBin (a helper binary)');
  if (Object.keys(conf.bundle.macOS?.files ?? {}).length) found.push('macOS extra files');
  if (conf.bundle.windows?.nsis?.installerHooks) found.push('NSIS installer hooks');
  if (conf.bundle.windows?.nsis?.template) found.push('NSIS custom template');
  if (conf.bundle.windows?.wix) found.push('WiX configuration');
  const plugins = Object.keys(conf.plugins ?? {});
  if (plugins.some((p) => p !== 'updater')) found.push(`plugin config: ${plugins.join(', ')}`);
  return found;
}

/** The plugins the app actually loads, from the Rust builder, the Cargo manifest, and the JS packages. */
function pluginLists() {
  const lib = read('src-tauri/src/lib.rs');
  const rustInit = [...lib.matchAll(/\.plugin\((tauri_plugin_[a-z_]+)::/g)].map((m) => m[1]);
  const cargo = [...read('src-tauri/Cargo.toml').matchAll(/^(tauri-plugin-[a-z-]+)\s*=/gm)].map((m) => m[1]);
  const pkg = JSON.parse(read('package.json'));
  const js = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => d.startsWith('@tauri-apps/plugin-'));
  return { rustInit, cargo, js };
}

test('US-005-AC2: the app registers no background service, helper, or scheduled task', () => {
  for (const [name, conf] of builds) expect(backgroundEntries(conf), name).toEqual([]);
  const { rustInit, cargo, js } = pluginLists();
  expect(rustInit.sort()).toEqual(['tauri_plugin_dialog', 'tauri_plugin_process', 'tauri_plugin_updater']);
  expect(cargo.sort()).toEqual(['tauri-plugin-dialog', 'tauri-plugin-process', 'tauri-plugin-updater']);
  expect(js.sort()).toEqual(['@tauri-apps/plugin-dialog', '@tauri-apps/plugin-process', '@tauri-apps/plugin-updater']);
  // No child process is started (an in-process thread for the self-test timeout is not a helper).
  expect(read('src-tauri/src/lib.rs')).not.toMatch(/Command::new|schtasks|launchctl|sidecar|ShellExecute/);
});

test('US-007-AC3: the app registers no autostart or login item', () => {
  for (const [name, conf] of builds) expect(backgroundEntries(conf), name).toEqual([]);
  const { rustInit, cargo, js } = pluginLists();
  for (const list of [rustInit, cargo, js]) expect(list.join(' ')).not.toMatch(/autostart|launch|login/i);
  const caps = read('src-tauri/capabilities/default.json');
  expect(caps).not.toMatch(/autostart/);
});
