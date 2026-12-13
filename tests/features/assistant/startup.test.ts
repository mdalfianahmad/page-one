// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { boot } from '../../../src/app/boot';
import { createFakePlatform } from '../../../src/platform/fake';

const flush = () => new Promise((r) => setTimeout(r, 0));

test('US-100-AC2: a launch with the setting off makes no setEnabled(true); turning it on calls it once, off calls setEnabled(false)', async () => {
  const platform = createFakePlatform();
  const ctx = await boot(platform);
  await flush();
  expect(platform.assistant.enabledCalls).not.toContain(true);
  expect(platform.assistant.listening).toBe(false);

  await ctx.settings.set('assistant.enabled', true);
  await flush();
  expect(platform.assistant.enabledCalls.filter((c) => c)).toEqual([true]);
  expect(platform.assistant.listening).toBe(true);

  // Another setting changing does not call the driver again.
  await ctx.settings.set('assistant.enabled', true);
  await flush();
  expect(platform.assistant.enabledCalls.filter((c) => c)).toEqual([true]);

  await ctx.settings.set('assistant.enabled', false);
  await flush();
  expect(platform.assistant.enabledCalls.at(-1)).toBe(false);
  expect(platform.assistant.enabledCalls.filter((c) => c)).toEqual([true]);
  expect(platform.assistant.listening).toBe(false);
});

test('US-100-AC2: a launch with the setting on (from the last run) calls setEnabled(true) once', async () => {
  const platform = createFakePlatform();
  await platform.fs.appData.write('settings', 'settings.json', JSON.stringify({ 'assistant.enabled': true }));
  await boot(platform);
  await flush();
  expect(platform.assistant.enabledCalls).toEqual([true]);
});
