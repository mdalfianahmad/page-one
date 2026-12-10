import { createFakePlatform } from '../../src/platform/fake';
import { createNoticeStore } from '../../src/ui/notices/store';
import { createSettingsStore } from '../../src/app/settingsStore';
import { createLifecycle } from '../../src/platform/lifecycle';
import type { AppContext } from '../../src/app/types';

export function testContext(): AppContext & { platform: ReturnType<typeof createFakePlatform> } {
  const platform = createFakePlatform({ wall: Date.UTC(2031, 0, 2, 3, 4, 5) });
  const notices = createNoticeStore();
  const settings = createSettingsStore({ fs: platform.fs, log: platform.log, notices, defs: [] });
  return { platform, notices, settings, lifecycle: createLifecycle() };
}
