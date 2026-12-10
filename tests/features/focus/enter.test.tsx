// @vitest-environment jsdom
// US-062-AC1: the Focus button and the shortcut put the window in full screen, showing the page and the
// bottom bar (what else is hidden is checked with the real stylesheet in tests/e2e/titlepage/focus.spec.ts).
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../../src/platform/fake';
import { bar, click, focusOn, key, openScript } from './support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.focus;
});

test('US-062-AC1: the Focus button and the shortcut each put the window in full screen with only the page and the bottom bar', async () => {
  // The Focus button.
  const one = createFakePlatform();
  await openScript(one);
  expect(await one.window.isFullscreen()).toBe(false);
  expect(bar()).toBeNull();
  await click('Focus');
  expect(await one.window.isFullscreen()).toBe(true);
  expect(focusOn()).toBe(true);
  expect(document.querySelector('.script-page .script-editor')).not.toBeNull();
  const pill = bar()!;
  expect(pill).not.toBeNull();
  expect(within(pill).getByRole('button', { name: 'Exit focus' })).toBeTruthy();
  expect(pill.textContent).toContain('Page 1 of 1');
  cleanup();
  delete document.documentElement.dataset.focus;

  // The shortcut (Ctrl/Cmd+Shift+F), from the editor.
  const two = createFakePlatform();
  await openScript(two);
  expect(await key('F', { mod: true, shift: true })).toBe(true);
  expect(await two.window.isFullscreen()).toBe(true);
  expect(focusOn()).toBe(true);
  expect(bar()).not.toBeNull();
});
