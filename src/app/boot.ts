// Startup: choose drivers, load settings, expose the test hook when running on fakes.
import { createFakePlatform } from '../platform/fake';
import { createLifecycle } from '../platform/lifecycle';
import type { Platform } from '../platform/types';
import { createNoticeStore } from '../ui/notices/store';
import { runChecks } from '../selftest/runner';
import { checks, settings, startups } from './registries';
import { createQuit, runStartups } from './startup';
import { createSettingsStore } from './settingsStore';
import type { AppContext } from './types';

export interface TestHook {
  notify(text: string, key?: string): void;
  runSelfTest(forceFail?: boolean): ReturnType<typeof runChecks>;
  ctx: AppContext;
}

declare global {
  interface Window {
    __pageOne?: TestHook;
  }
}

/** The real drivers are installed by src/platform/tauri (S1) before boot; without them the fakes run. */
export async function boot(platform: Platform = createFakePlatform()): Promise<AppContext> {
  const notices = createNoticeStore();
  const ctx: AppContext = {
    platform,
    notices,
    settings: createSettingsStore({ fs: platform.fs, log: platform.log, notices, defs: settings() }),
    lifecycle: createLifecycle(),
  };
  await ctx.settings.load();
  // Closing the window runs the quit sequence instead of closing at once.
  const quit = createQuit(ctx);
  platform.window.onCloseRequested(() => void quit());
  await runStartups(startups(), ctx);
  if (platform.kind === 'fake') {
    window.__pageOne = {
      ctx,
      notify: (text, key) => void notices.show(key === undefined ? { text } : { text, key }),
      runSelfTest: (forceFail = false) => runChecks(checks(), { platform, forceFail }),
    };
  }
  return ctx;
}
