// @vitest-environment jsdom
// US-063-AC3: quitting in focus mode and relaunching opens the app in its normal view. Focus mode is
// never stored.
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../../src/platform/fake';
import { settle } from '../files/support';
import { bar, click, focusOn, openScript } from './support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.focus;
});

const BEFORE = { width: 1280, height: 800, x: 80, y: 40 };
const settingsFile = (p: ReturnType<typeof createFakePlatform>) => p.fs.appData.read('settings', 'settings.json');

test('US-063-AC3: quitting in focus mode and relaunching opens the app in its normal view', async () => {
  const platform = createFakePlatform();
  await platform.window.setBounds(BEFORE);
  await openScript(platform);
  const settingsBefore = await settingsFile(platform);
  await click('Focus');
  expect(focusOn()).toBe(true);
  expect(await platform.window.isFullscreen()).toBe(true);
  await platform.window.setBounds({ width: 2560, height: 1440, x: 0, y: 0 });

  // Quit through the window's close request (the only quit path).
  await act(async () => platform.window.requestClose());
  await settle(12);
  expect(platform.window.closed).toBe(true);
  // Nothing about focus mode was stored, and the window was left at its normal size and position.
  expect(await settingsFile(platform)).toBe(settingsBefore);
  expect(await platform.window.isFullscreen()).toBe(false);
  expect(await platform.window.getBounds()).toEqual(BEFORE);
  cleanup();
  delete document.documentElement.dataset.focus;

  // Relaunch: the normal view, with the chrome and no focus bar.
  await openScript(platform);
  expect(focusOn()).toBe(false);
  expect(bar()).toBeNull();
  expect(document.querySelector('header.topbar')).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Focus' })).toBeTruthy();
  expect(await platform.window.isFullscreen()).toBe(false);
});
