// A context on the fake drivers with every registered setting, and helpers to drive the update feature.
import { settings, startups } from '../../../src/app/registries';
import { createSettingsStore } from '../../../src/app/settingsStore';
import type { AppContext } from '../../../src/app/types';
import { createFakePlatform, type FakePlatform } from '../../../src/platform/fake';
import { createLifecycle } from '../../../src/platform/lifecycle';
import { createNoticeStore } from '../../../src/ui/notices/store';
import { featureFor } from '../../../src/features/update';

export const T0 = Date.UTC(2031, 0, 2, 3, 4, 5);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export type UpdateTestContext = AppContext & { platform: FakePlatform };

/** A fresh app context. Pass `platform` to simulate the next launch on the same disk. */
export async function updateContext(opts: { platform?: FakePlatform; automatic?: boolean } = {}): Promise<UpdateTestContext> {
  const platform = opts.platform ?? createFakePlatform({ wall: T0 });
  const notices = createNoticeStore();
  const store = createSettingsStore({ fs: platform.fs, log: platform.log, notices, defs: settings() });
  await store.load();
  if (opts.automatic !== undefined) await store.set('update.automatic', opts.automatic);
  return { platform, notices, settings: store, lifecycle: createLifecycle() };
}

/** Starts the feature the way boot() does: through its file in src/startup. */
export async function launch(ctx: AppContext, opts: { settle?: boolean } = {}): Promise<() => void> {
  const def = startups().find((s) => s.name === 'update');
  if (!def) throw new Error('no update startup');
  const stop = (await def.start(ctx)) ?? (() => undefined);
  if (opts.settle !== false) await settle(ctx);
  return stop;
}

/** Waits until the update feature has finished whatever it started. */
export async function settle(ctx: AppContext): Promise<void> {
  for (let i = 0; i < 10; i += 1) {
    await featureFor(ctx).idle();
    await Promise.resolve();
  }
}

export async function logText(ctx: UpdateTestContext): Promise<string> {
  return (await ctx.platform.fs.appData.read('log', 'app.log')) ?? '';
}

export const noticeTexts = (ctx: AppContext) => ctx.notices.list().map((n) => n.text);

/** Lets pending promise callbacks run until `done()` holds (no timers, no real time). */
export async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i += 1) await Promise.resolve();
  if (!done()) throw new Error('condition never held');
}
