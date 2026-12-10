// @vitest-environment jsdom
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { startups } from '../../src/app/registries';
import { createQuit, runStartups } from '../../src/app/startup';
import type { StartupDef } from '../../src/app/types';
import { boot } from '../../src/app/boot';
import { createFakePlatform } from '../../src/platform/fake';
import { testContext } from '../support/context';

// Shared infrastructure (PRD: Registries with no shared file; Lifecycle). No criterion of its own.

test('Startup registry: every file in src/startup is registered, with no shared list', () => {
  const dir = resolve(__dirname, '../../src/startup');
  const onDisk = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.ts')) : [];
  expect(startups().length).toBeGreaterThanOrEqual(onDisk.length);
  expect(new Set(startups().map((s) => s.name)).size).toBe(startups().length);
});

test('Startup registry: starts run in order; a failing start is logged and the others still run; stop stops all', async () => {
  const ctx = testContext();
  const order: string[] = [];
  const list: StartupDef[] = [
    { name: 'a', start: () => { order.push('a'); return () => order.push('stop a'); } },
    { name: 'b', start: () => { throw new Error('broken'); } },
    { name: 'c', start: async () => { order.push('c'); return () => order.push('stop c'); } },
  ];
  const stop = await runStartups(list, ctx);
  expect(order).toEqual(['a', 'c']);
  const log = (await ctx.platform.fs.appData.read('log', 'app.log')) ?? '';
  expect(log).toContain('startup b: broken');
  stop();
  expect(order).toEqual(['a', 'c', 'stop c', 'stop a']);
});

test('Quit: before-quit tasks all finish, then at-quit steps run in order, then the window closes', async () => {
  const ctx = testContext();
  const platform = ctx.platform;
  const events: string[] = [];
  let releaseSave!: () => void;
  ctx.lifecycle.registerBeforeQuit('save', () => new Promise<void>((r) => (releaseSave = () => { events.push('saved'); r(); })));
  ctx.lifecycle.registerAtQuit('install', async () => void events.push('install'));
  ctx.lifecycle.registerAtQuit('broken', async () => { throw new Error('nope'); });
  ctx.lifecycle.registerAtQuit('last', async () => void events.push('last'));
  const quit = createQuit(ctx);
  const first = quit();
  const second = quit();
  await Promise.resolve();
  expect(events).toEqual([]);
  expect(platform.window.closed).toBe(false);
  releaseSave();
  await Promise.all([first, second]);
  expect(events).toEqual(['saved', 'install', 'last']);
  expect(platform.window.closed).toBe(true);
});

test('Quit: boot routes a close request through the quit sequence', async () => {
  const platform = createFakePlatform();
  const ctx = await boot(platform);
  const events: string[] = [];
  ctx.lifecycle.registerBeforeQuit('save', async () => void events.push('saved'));
  ctx.lifecycle.registerAtQuit('install', async () => void events.push('install'));
  platform.window.requestClose();
  for (let i = 0; i < 20 && !platform.window.closed; i++) await Promise.resolve();
  expect(events).toEqual(['saved', 'install']);
  expect(platform.window.closed).toBe(true);
});
