// Desktop startup. The desktop build (src-tauri/vite.config.ts) rewrites `boot()` in src/main.tsx to
// `startTauri(boot)`: boot on the real drivers, then run the self-test if launched with --self-test.
import type { AppContext, CheckDef } from '../../app/types';
import { checks } from '../../app/registries';
import { runChecks } from '../../selftest/runner';
import type { Platform, SelfTestResult } from '../types';
import { createTauriPlatform } from './index';
import { call } from './invoke';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * With `--self-test <path>`: runs every check, hands the results to the native side (which writes
 * the JSON and exits 0 only if all passed), and returns true. Without it, does nothing.
 */
export async function runSelfTestIfRequested(platform: Platform, list: CheckDef[], extra: SelfTestResult[] = []): Promise<boolean> {
  const { selfTest } = await platform.window.launchArgs();
  if (!selfTest) return false;
  let results: SelfTestResult[];
  try {
    results = await runChecks(list, { platform, forceFail: selfTest.forceFail });
  } catch (e) {
    results = [{ name: 'selftest-runner', pass: false, detail: message(e) }];
  }
  await platform.window.finishSelfTest([...extra, ...results]);
  return true;
}

export async function startTauri(boot: (platform: Platform) => Promise<AppContext>): Promise<AppContext> {
  const info = await call<{ fallback: boolean }>('app_build_info').catch(() => ({ fallback: false }));
  const platform = createTauriPlatform({ fallback: info.fallback });
  try {
    const ctx = await boot(platform);
    void runSelfTestIfRequested(platform, checks());
    return ctx;
  } catch (e) {
    // A boot failure is reported by the self-test instead of leaving it to time out.
    void runSelfTestIfRequested(platform, checks(), [{ name: 'boot', pass: false, detail: message(e) }]);
    throw e;
  }
}
