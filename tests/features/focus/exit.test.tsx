// @vitest-environment jsdom
// US-063-AC1: Esc, the shortcut, and the "Exit focus" button each return the window to its previous size
// and position.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../../src/platform/fake';
import { bar, click, focusOn, key, openScript } from './support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.focus;
});

const BEFORE = { width: 1200, height: 780, x: 140, y: 60 };
const FULL = { width: 2560, height: 1440, x: 0, y: 0 };

const ways: [string, () => Promise<unknown>][] = [
  ['Esc', () => key('Escape')],
  ['the shortcut', () => key('F', { mod: true, shift: true })],
  ['the Exit focus button', () => click('Exit focus')],
];

test('US-063-AC1: Esc, the shortcut, and the Exit focus button each return the window to its previous size and position', async () => {
  for (const [name, leave] of ways) {
    const platform = createFakePlatform();
    await platform.window.setBounds(BEFORE);
    await openScript(platform);
    await click('Focus');
    expect(await platform.window.isFullscreen(), name).toBe(true);
    // The operating system resizes the window to the screen while it is full screen.
    await platform.window.setBounds(FULL);

    await leave();
    expect(await platform.window.isFullscreen(), name).toBe(false);
    expect(await platform.window.getBounds(), name).toEqual(BEFORE);
    expect(focusOn(), name).toBe(false);
    expect(bar(), name).toBeNull();
    cleanup();
  }
});
