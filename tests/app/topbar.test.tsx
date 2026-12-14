// @vitest-environment jsdom
// US-099-AC6: one top bar on macOS, showing the open script's name.
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../src/platform/fake';
import { openScript } from '../features/autocomplete/support';
import { launch, settle } from '../features/files/support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.os;
});

const bar = () => screen.getByRole('banner');

test('US-099-AC6: the top bar shows "Page One" with no script, then the open script\'s name', async () => {
  await launch({ platform: createFakePlatform() });
  await settle();
  expect(bar().querySelector('.script-name')?.textContent).toBe('Page One');
  cleanup();
  await openScript('INT. ROOM - DAY\n', '/w/The Late Shift.fountain');
  expect(bar().querySelector('.script-name')?.textContent).toBe('The Late Shift');
});

test('US-099-AC6: on macOS the top bar (and the focus-mode strip) drags the window, and the page knows it runs on macOS', async () => {
  const platform = createFakePlatform();
  platform.window.osName = 'macos';
  await launch({ platform });
  await settle();
  expect(bar().hasAttribute('data-tauri-drag-region')).toBe(true);
  expect(document.querySelector('.window-strip')!.hasAttribute('data-tauri-drag-region')).toBe(true);
  expect(document.documentElement.dataset.os).toBe('macos');
});

test('US-099-AC6: on Windows the system title bar drags the window, not the top bar', async () => {
  const platform = createFakePlatform();
  platform.window.osName = 'windows';
  await launch({ platform });
  await settle();
  expect(document.querySelectorAll('[data-tauri-drag-region]')).toHaveLength(0);
  expect(document.documentElement.dataset.os).toBe('windows');
});
