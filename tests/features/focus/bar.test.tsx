// @vitest-environment jsdom
// US-062-AC4: the bottom bar hides after 2 seconds of typing and reappears on mouse movement.
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { FOCUS_BAR_HIDE_MS } from '../../../src/core/constants';
import { createFakePlatform } from '../../../src/platform/fake';
import { advance, typeText } from '../files/support';
import { click, key, openScript } from './support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.focus;
});

const pill = () => document.querySelector<HTMLElement>('section.focus-bar')!;

test('US-062-AC4: the bottom bar hides after 2 seconds of typing and reappears on mouse movement', async () => {
  const platform = createFakePlatform();
  await openScript(platform);
  await click('Focus');
  expect(pill().hidden).toBe(false);

  // Showing, without typing, the bar stays.
  await advance(platform, FOCUS_BAR_HIDE_MS * 3);
  expect(pill().hidden).toBe(false);

  // Typing: the bar is still there just before 2 seconds, and gone at 2 seconds.
  await key('a');
  await typeText('a');
  await advance(platform, FOCUS_BAR_HIDE_MS / 2);
  await key('b');
  await typeText('b');
  await advance(platform, FOCUS_BAR_HIDE_MS / 2 - 1);
  expect(pill().hidden).toBe(false);
  await advance(platform, 1);
  expect(pill().hidden).toBe(true);
  expect(screen.queryByRole('region', { name: 'Focus bar' })).toBeNull();

  // Mouse movement brings it back; it stays until typing goes on for 2 seconds again.
  await act(async () => void fireEvent.mouseMove(document, { clientX: 10, clientY: 10 }));
  expect(pill().hidden).toBe(false);
  await advance(platform, FOCUS_BAR_HIDE_MS * 2);
  expect(pill().hidden).toBe(false);
  await key('c');
  await advance(platform, FOCUS_BAR_HIDE_MS);
  expect(pill().hidden).toBe(true);
});
