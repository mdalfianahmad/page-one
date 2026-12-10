// @vitest-environment jsdom
// US-061-AC2: the scratchpad panel collapses, expands, and resizes; its state is remembered in settings.
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { createFakePlatform } from '../../../src/platform/fake';
import { settle } from '../files/support';
import { openScript, SCRIPT } from './support';

afterEach(cleanup);

const panel = () => screen.getByRole('region', { name: 'Scratchpad panel' });
const handle = () => screen.getByRole('separator', { name: 'Resize scratchpad' });
const stored = async (p: ReturnType<typeof createFakePlatform>) =>
  JSON.parse((await p.fs.appData.read('settings', 'settings.json')) ?? '{}')['scratchpad.panel'] as unknown;
const press = async (key: string) => {
  await act(async () => void fireEvent.keyDown(handle(), { key }));
  await settle();
};
const click = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole('button', { name })));
  await settle();
};

test('US-061-AC2: the panel collapses, expands, and resizes, and its state is remembered in settings', async () => {
  const platform = createFakePlatform();
  await openScript(SCRIPT, platform);
  expect(screen.getByRole('textbox', { name: 'Scratchpad' })).toBeTruthy();
  const start = Number(handle().getAttribute('aria-valuenow'));
  expect(panel().style.height).toBe(`${start}px`);

  // Resize: taller by two steps, then one step back.
  await press('ArrowUp');
  await press('ArrowUp');
  await press('ArrowDown');
  const height = Number(handle().getAttribute('aria-valuenow'));
  expect(height).toBeGreaterThan(start);
  expect(panel().style.height).toBe(`${height}px`);
  expect(await stored(platform)).toEqual({ collapsed: false, height });

  // Collapse: the notes are out of sight; the state is saved.
  await click('Collapse scratchpad');
  expect(screen.queryByRole('textbox', { name: 'Scratchpad' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Expand scratchpad' }).getAttribute('aria-expanded')).toBe('false');
  expect(await stored(platform)).toEqual({ collapsed: true, height });

  // Relaunch: still collapsed; expanding brings back the same height.
  cleanup();
  await openScript('', platform);
  expect(screen.queryByRole('textbox', { name: 'Scratchpad' })).toBeNull();
  await click('Expand scratchpad');
  expect(screen.getByRole('textbox', { name: 'Scratchpad' })).toBeTruthy();
  expect(panel().style.height).toBe(`${height}px`);
  expect(await stored(platform)).toEqual({ collapsed: false, height });

  // Relaunch again: open, at the remembered height.
  cleanup();
  await openScript('', platform);
  expect(screen.getByRole('textbox', { name: 'Scratchpad' })).toBeTruthy();
  expect(Number(handle().getAttribute('aria-valuenow'))).toBe(height);
});
