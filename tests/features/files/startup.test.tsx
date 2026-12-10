// @vitest-environment jsdom
// Launch, drop, and quit handling for files run from the startup registry (src/startup/files.ts),
// so they work before, and without, any view being shown.
import { expect, test } from 'vitest';
import { boot } from '../../../src/app/boot';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform } from '../../../src/platform/fake';
import { fixtureText } from '../../support/fixtures';

const LATE = '/w/late-shift.fountain';
const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
};

test('US-011-AC1: a path handed over by the OS at launch opens from the startup registry, before any view is shown', async () => {
  const p = createFakePlatform();
  p.fs.putScript(LATE, fixtureText('late-shift.fountain'));
  p.window.args = { scriptPath: LATE, selfTest: null };
  const ctx = await boot(p); // no view rendered
  await flush();
  expect(filesFor(ctx).state().path).toBe(LATE);
});

test('US-011-AC1: a path the OS hands over while running (file drop) opens from the startup registry, before any view is shown', async () => {
  const p = createFakePlatform();
  p.fs.putScript(LATE, fixtureText('late-shift.fountain'));
  const ctx = await boot(p); // no view rendered
  p.window.drop(LATE);
  await flush();
  expect(filesFor(ctx).state().path).toBe(LATE);
});
