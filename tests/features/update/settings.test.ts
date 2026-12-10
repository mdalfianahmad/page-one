// US-008-AC1, US-004-AC1, US-004-AC2: the automatic-update setting and settings that survive an update.
import { expect, test } from 'vitest';
import { settings } from '../../../src/app/registries';
import { createSettingsStore } from '../../../src/app/settingsStore';
import type { SettingDef } from '../../../src/app/types';
import { createFakePlatform } from '../../../src/platform/fake';
import { createNoticeStore } from '../../../src/ui/notices/store';
import { T0 } from './support';

// Settings that later sessions register. Declared here so the test does not depend on their files.
const laterDefs: SettingDef[] = [
  { key: 'theme', label: 'Theme', default: 'system', validate: (v): v is string => v === 'system' || v === 'light' || v === 'dark' },
  { key: 'paper.default', label: 'Default paper size', default: 'letter', validate: (v): v is string => v === 'letter' || v === 'a4' },
  { key: 'zoom', label: 'Zoom', default: 100, validate: (v): v is number => typeof v === 'number' && v >= 50 && v <= 200 },
  { key: 'recent.files', label: 'Recent files', default: [], validate: (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string') },
];

function store(platform: ReturnType<typeof createFakePlatform>) {
  const notices = createNoticeStore();
  const defs = [...settings().filter((d) => !laterDefs.some((l) => l.key === d.key)), ...laterDefs];
  return { notices, store: createSettingsStore({ fs: platform.fs, log: platform.log, notices, defs }) };
}

test('US-008-AC1: "Update automatically" is registered, on by default, and persists across launches', async () => {
  const def = settings().find((d) => d.key === 'update.automatic');
  expect(def).toBeDefined();
  expect(def!.label).toBe('Update automatically');
  expect(def!.default).toBe(true);
  expect(def!.validate(false)).toBe(true);
  expect(def!.validate('no')).toBe(false);

  const platform = createFakePlatform({ wall: T0 });
  const first = store(platform).store;
  await first.load();
  expect(first.get('update.automatic')).toBe(true);
  await first.set('update.automatic', false);

  const next = store(platform).store;
  await next.load();
  expect(next.get('update.automatic')).toBe(false);
});

test('US-004-AC1: a settings file from an earlier version keeps theme, paper, zoom, recent files, and the update choice', async () => {
  const platform = createFakePlatform({ wall: T0 });
  const earlier = {
    theme: 'dark',
    'paper.default': 'a4',
    zoom: 125,
    'recent.files': ['/w/late-shift.fountain', '/w/pilot.fountain'],
    'update.automatic': false,
  };
  await platform.fs.appData.write('settings', 'settings.json', JSON.stringify(earlier));
  const { store: s, notices } = store(platform);
  await s.load();
  expect(s.get('theme')).toBe('dark');
  expect(s.get('paper.default')).toBe('a4');
  expect(s.get('zoom')).toBe(125);
  expect(s.get('recent.files')).toEqual(['/w/late-shift.fountain', '/w/pilot.fountain']);
  expect(s.get('update.automatic')).toBe(false);
  // Loaded without error: no reset notice, no file moved aside, the file is unchanged.
  expect(notices.list()).toEqual([]);
  expect(platform.fs.appDataNames('settings')).toEqual(['settings.json']);
  expect(JSON.parse((await platform.fs.appData.read('settings', 'settings.json'))!)).toEqual(earlier);
});

test('US-004-AC2: unknown keys load without error, known values stay, and unknown keys are written back unchanged', async () => {
  const platform = createFakePlatform({ wall: T0 });
  const newer = {
    theme: 'light',
    'update.automatic': false,
    'future.layout': { columns: 2, names: ['a', 'b'] },
    'future.flag': true,
  };
  await platform.fs.appData.write('settings', 'settings.json', JSON.stringify(newer));
  const { store: s, notices } = store(platform);
  await s.load();
  expect(notices.list()).toEqual([]);
  expect(s.get('theme')).toBe('light');
  expect(s.get('update.automatic')).toBe(false);

  // A write by this version keeps what it does not understand.
  await s.set('update.automatic', true);
  const written = JSON.parse((await platform.fs.appData.read('settings', 'settings.json'))!);
  expect(written['future.layout']).toEqual({ columns: 2, names: ['a', 'b'] });
  expect(written['future.flag']).toBe(true);
  expect(written.theme).toBe('light');
  expect(written['update.automatic']).toBe(true);
});
