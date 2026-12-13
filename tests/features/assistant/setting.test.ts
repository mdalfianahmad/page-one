// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { boot } from '../../../src/app/boot';
import { settings } from '../../../src/app/registries';
import { createFakePlatform } from '../../../src/platform/fake';

test('US-100-AC1: "Allow AI assistants" (assistant.enabled, section "AI assistants") is off by default and persists across launches', async () => {
  const def = settings().find((s) => s.key === 'assistant.enabled');
  expect(def).toMatchObject({ key: 'assistant.enabled', label: 'Allow AI assistants', default: false, section: 'AI assistants' });
  expect(def!.validate(true)).toBe(true);
  expect(def!.validate('yes')).toBe(false);

  const platform = createFakePlatform();
  const first = await boot(platform);
  expect(first.settings.get('assistant.enabled')).toBe(false);
  await first.settings.set('assistant.enabled', true);

  // A second launch on the same settings folder.
  const second = await boot(platform);
  expect(second.settings.get('assistant.enabled')).toBe(true);
  expect(JSON.parse((await platform.fs.appData.read('settings', 'settings.json'))!)['assistant.enabled']).toBe(true);
});

test('US-108-AC1: "Let AI write without asking" (assistant.writeWithoutAsking, section "AI assistants") is off by default and persists across launches', async () => {
  const def = settings().find((s) => s.key === 'assistant.writeWithoutAsking');
  expect(def).toMatchObject({ key: 'assistant.writeWithoutAsking', label: 'Let AI write without asking', default: false, section: 'AI assistants' });
  expect(def!.validate(false)).toBe(true);
  expect(def!.validate(1)).toBe(false);

  const platform = createFakePlatform();
  const first = await boot(platform);
  expect(first.settings.get('assistant.writeWithoutAsking')).toBe(false);
  await first.settings.set('assistant.writeWithoutAsking', true);
  const second = await boot(platform);
  expect(second.settings.get('assistant.writeWithoutAsking')).toBe(true);
});
