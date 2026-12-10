// @vitest-environment jsdom
// Window size rules (US-091). The window itself is native: its minimum size is enforced by the
// operating system from the window configuration, so the configuration is what is asserted here
// (a structural check; the real window is the owner's manual check). The app side is asserted on
// the real boot and quit sequence with fake drivers.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { boot } from '../../../src/app/boot';
import { createFakePlatform } from '../../../src/platform/fake';

const root = resolve(__dirname, '../../..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri/tauri.conf.json'), 'utf8'));
const main = (conf.app.windows as Record<string, unknown>[]).find((w) => w.label === 'main')!;

test('US-091-AC1: the window cannot be made smaller than 1024×640', () => {
  expect(conf.app.windows).toHaveLength(1);
  expect(main.resizable).toBe(true);
  // The native minimum is exactly the smallest named size.
  expect(main.minWidth).toBe(1024);
  expect(main.minHeight).toBe(640);
  // The opening size is not below it either.
  expect(main.width as number).toBeGreaterThanOrEqual(1024);
  expect(main.height as number).toBeGreaterThanOrEqual(640);
  // Nothing in the Rust shell overrides the configured minimum at run time.
  const rust = ['src/lib.rs', 'src/main.rs', 'src/commands.rs'].map((p) => readFileSync(resolve(root, 'src-tauri', p), 'utf8')).join('\n');
  expect(rust).not.toMatch(/set_min_size|min_inner_size|set_size_constraints/);
});

test('US-091-AC4: no window position is saved, so the window always opens where the OS places it on the main display', async () => {
  // The configuration centres the first window on the main display and names no position.
  expect(main.center).toBe(true);
  expect(main).not.toHaveProperty('x');
  expect(main.y).toBeUndefined();
  // No window-state plugin restores an old position.
  const cargo = readFileSync(resolve(root, 'src-tauri/Cargo.toml'), 'utf8');
  expect(cargo).not.toMatch(/window-state/);

  // A launch with the window moved to a display that is gone, then a quit, then a fresh launch on the
  // same disk: the app never sets the window's position.
  const platform = createFakePlatform();
  const off = { width: 1440, height: 900, x: 5120, y: -2000 };
  await boot(platform);
  await platform.window.setBounds(off);
  platform.window.requestClose();
  await expect.poll(() => platform.window.closed).toBe(true);

  const again = createFakePlatform();
  // Same app data as the first launch.
  const names: string[] = [];
  for (const area of ['settings', 'log'] as const) {
    for (const name of platform.fs.appDataNames(area)) {
      names.push(name);
      const text = await platform.fs.appData.read(area, name);
      if (text !== null) await again.fs.appData.write(area, name, text);
    }
  }
  const placed: unknown[] = [];
  const setBounds = again.window.setBounds.bind(again.window);
  again.window.setBounds = async (b) => {
    placed.push(b);
    await setBounds(b);
  };
  await boot(again);
  expect(placed).toEqual([]);
  expect(await again.window.getBounds()).not.toMatchObject({ x: off.x, y: off.y });
  // No stored file holds the old position.
  for (const name of platform.fs.appDataNames('settings')) {
    expect(await platform.fs.appData.read('settings', name)).not.toContain('5120');
  }
  expect(names.length).toBeGreaterThan(0);
});
