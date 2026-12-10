// The self-test as the built app runs it: the Tauri platform reads the launch arguments natively,
// runs every registered check, and hands the results to the native `selftest_finish` command.
// Node stands in for the webview here; the real webview run is the CI self-test job (US-095-AC4).
import { beforeEach, expect, test, vi } from 'vitest';

const calls: { cmd: string; args: unknown }[] = [];
let launchArgs: unknown = { scriptPath: null, selfTest: null };

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string, args?: unknown) => {
    calls.push({ cmd, args });
    if (cmd === 'app_launch_args') return launchArgs;
    if (cmd === 'app_build_info') return { fallback: false };
    if (cmd === 'fileio_read') throw { kind: 'not_implemented', message: 'fileio_read is not implemented yet' };
    return null;
  }),
  Channel: class {
    onmessage: (m: unknown) => void = () => {};
  },
}));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({}) }));
vi.mock('@tauri-apps/api/app', () => ({ getVersion: async () => '0.0.0-test' }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check: async () => null }));

import { checks } from '../../../src/app/registries';
import { DriverError } from '../../../src/platform/types';
import { createTauriPlatform } from '../../../src/platform/tauri';
import { runSelfTestIfRequested } from '../../../src/platform/tauri/start';

beforeEach(() => {
  calls.length = 0;
  launchArgs = { scriptPath: null, selfTest: null };
});

const finishCalls = () => calls.filter((c) => c.cmd === 'selftest_finish');

test('US-095-AC1: with --self-test, every registered check runs and the results go to the native finish', async () => {
  launchArgs = { scriptPath: null, selfTest: { resultPath: '/tmp/result.json', forceFail: false } };
  const ran = await runSelfTestIfRequested(createTauriPlatform(), checks());
  expect(ran).toBe(true);
  expect(finishCalls()).toHaveLength(1);
  const { results } = finishCalls()[0]!.args as { results: { name: string; pass: boolean; detail: string }[] };
  expect(results.map((r) => r.name)).toEqual(checks().map((c) => c.name));
  for (const r of results) {
    expect(typeof r.pass).toBe('boolean');
    expect(typeof r.detail).toBe('string');
  }
  expect(results.find((r) => r.name === 'force-fail')).toMatchObject({ pass: true });
});

test('US-095-AC1: without --self-test, nothing runs and the app is not told to exit', async () => {
  const ran = await runSelfTestIfRequested(createTauriPlatform(), checks());
  expect(ran).toBe(false);
  expect(finishCalls()).toHaveLength(0);
});

test('US-095-AC2: with --self-test-fail, the built-in check fails and the failure reaches the native finish', async () => {
  launchArgs = { scriptPath: null, selfTest: { resultPath: '/tmp/result.json', forceFail: true } };
  await runSelfTestIfRequested(createTauriPlatform(), checks());
  const { results } = finishCalls()[0]!.args as { results: { name: string; pass: boolean; detail: string }[] };
  const forced = results.find((r) => r.name === 'force-fail');
  expect(forced).toMatchObject({ pass: false });
  expect(forced!.detail).toMatch(/on purpose/);
});

test('US-095-AC1: a check runner that blows up still reports a failing result instead of hanging', async () => {
  launchArgs = { scriptPath: null, selfTest: { resultPath: '/tmp/result.json', forceFail: false } };
  const exploding = Object.assign([{ name: 'x', run: () => {} }], {
    [Symbol.iterator]: () => {
      throw new Error('registry broke');
    },
  });
  await runSelfTestIfRequested(createTauriPlatform(), exploding);
  const { results } = finishCalls()[0]!.args as { results: { name: string; pass: boolean; detail: string }[] };
  expect(results).toEqual([{ name: 'selftest-runner', pass: false, detail: 'registry broke' }]);
});

test('tauri drivers: a native rejection becomes a DriverError of the same kind', async () => {
  const p = createTauriPlatform();
  const err = await p.fs.read('/a.fountain').catch((e: unknown) => e);
  expect(err).toBeInstanceOf(DriverError);
  expect((err as DriverError).kind).toBe('not_implemented');
  expect(calls.at(-1)).toEqual({ cmd: 'fileio_read', args: { path: '/a.fountain' } });
});

test('tauri drivers: the window driver finishes the self-test through the native command', async () => {
  const p = createTauriPlatform();
  await p.window.finishSelfTest([{ name: 'a', pass: true, detail: '' }]);
  expect(finishCalls()).toEqual([{ cmd: 'selftest_finish', args: { results: [{ name: 'a', pass: true, detail: '' }] } }]);
  expect(p.kind).toBe('tauri');
});
