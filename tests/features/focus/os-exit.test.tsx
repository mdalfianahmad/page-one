// @vitest-environment jsdom
// US-063-MC1 (automated part; the manual check stays with the owner): when the operating system takes the
// window out of full screen (green button on macOS, F11-style on Windows), focus mode ends too. The web side
// sees the webview resize; the `window` driver then says whether the window is still full screen.
import { act, cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../../src/platform/fake';
import { settle } from '../files/support';
import { bar, click, focusOn, openScript } from './support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.focus;
});

const resize = async () => {
  await act(async () => void window.dispatchEvent(new Event('resize')));
  await settle();
};

test('US-063-MC1 proxy: the window leaving full screen without the app (operating system exit) ends focus mode', async () => {
  const platform = createFakePlatform();
  await openScript(platform);
  await click('Focus');
  expect(focusOn()).toBe(true);
  expect(await platform.window.isFullscreen()).toBe(true);

  // A resize while the window is still full screen changes nothing.
  await resize();
  expect(focusOn()).toBe(true);
  expect(bar()).not.toBeNull();

  // The operating system's own exit: the window is no longer full screen, the webview resizes.
  await platform.window.setFullscreen(false);
  await resize();
  expect(focusOn()).toBe(false);
  expect(bar()).toBeNull();
  expect(await platform.window.isFullscreen()).toBe(false);

  // Focus mode can be entered again afterwards.
  await click('Focus');
  expect(focusOn()).toBe(true);
  expect(await platform.window.isFullscreen()).toBe(true);
});

test('US-063-MC1 proxy: resizes while the window is still entering full screen do not end focus mode', async () => {
  const platform = createFakePlatform();
  // The window reports "not full screen" until the operating system's animation finishes.
  let animating = true;
  const real = platform.window.isFullscreen;
  platform.window.isFullscreen = async () => (animating ? false : real());
  await openScript(platform);
  await click('Focus');
  await resize();
  await resize();
  expect(focusOn()).toBe(true);
  animating = false;
  await resize();
  expect(focusOn()).toBe(true);
  // Only a change from full screen to not full screen counts as leaving.
  await platform.window.setFullscreen(false);
  await resize();
  expect(focusOn()).toBe(false);
});
