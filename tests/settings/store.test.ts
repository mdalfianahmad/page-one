// @vitest-environment node
import { describe, expect, test } from 'vitest';
import { createSettingsStore } from '../../src/app/settingsStore';
import { createFakeFs, createFakeClock } from '../../src/platform/fake';
import { createLog } from '../../src/platform/log';
import { createNoticeStore } from '../../src/ui/notices/store';
import type { SettingDef } from '../../src/app/types';
import { settings as registeredSettings } from '../../src/app/registries';

const defs: SettingDef[] = [
  { key: 'zoom', label: 'Zoom', default: 100, validate: (v): v is number => typeof v === 'number' },
  { key: 'theme', label: 'Theme', default: 'light', validate: (v): v is string => v === 'light' || v === 'dark' },
  { key: 'autoUpdate', label: 'Update automatically', default: true, validate: (v): v is boolean => typeof v === 'boolean' },
];

function launch(fs = createFakeFs()) {
  const notices = createNoticeStore();
  const log = createLog({ fs, clock: createFakeClock({ wall: Date.UTC(2031, 0, 1) }) });
  const store = createSettingsStore({ fs, log, notices, defs: [...registeredSettings(), ...defs] });
  return { fs, notices, store };
}

describe('settings', () => {
  test('US-090-AC1: every registered value persists across launches', async () => {
    const first = launch();
    await first.store.load();
    await first.store.set('zoom', 125);
    await first.store.set('theme', 'dark');
    await first.store.set('autoUpdate', false);
    const second = launch(first.fs);
    await second.store.load();
    expect(second.store.get('zoom')).toBe(125);
    expect(second.store.get('theme')).toBe('dark');
    expect(second.store.get('autoUpdate')).toBe(false);
  });

  test('US-090-AC1: a registered setting absent from the file takes its declared default', async () => {
    const fs = createFakeFs();
    await fs.appData.write('settings', 'settings.json', JSON.stringify({ zoom: 150 }));
    const { store } = launch(fs);
    await store.load();
    expect(store.get('zoom')).toBe(150);
    expect(store.get('theme')).toBe('light');
    expect(store.get('autoUpdate')).toBe(true);
    for (const def of registeredSettings()) expect(store.get(def.key)).toEqual(def.default);
  });

  test('US-090-AC2: a corrupt settings file is replaced with defaults, kept as .bad, and a notice says so', async () => {
    const fs = createFakeFs();
    await fs.appData.write('settings', 'settings.json', '{"zoom": 150,');
    const { store, notices } = launch(fs);
    await store.load();
    expect(store.get('zoom')).toBe(100);
    expect(await fs.appData.read('settings', 'settings.json.bad')).toBe('{"zoom": 150,');
    expect(JSON.parse((await fs.appData.read('settings', 'settings.json')) ?? '')).toEqual({
      ...Object.fromEntries(registeredSettings().map((d) => [d.key, d.default])),
      zoom: 100,
      theme: 'light',
      autoUpdate: true,
    });
    expect(notices.list().map((n) => n.text)).toEqual([
      'Your settings could not be read, so the defaults are back. The old file was kept as settings.json.bad.',
    ]);
    expect((await fs.appData.read('log', 'app.log')) ?? '').toMatch(/settings_reset/);
  });

  test('US-090-AC2: an unreadable settings file is treated the same way', async () => {
    const fs = createFakeFs();
    await fs.appData.write('settings', 'settings.json', '{}');
    fs.failNext('appData.read', 'permission');
    const { store, notices } = launch(fs);
    await store.load();
    expect(store.get('theme')).toBe('light');
    expect(notices.list()).toHaveLength(1);
    expect(await fs.appData.read('settings', 'settings.json.bad')).toBe('{}');
  });
});
