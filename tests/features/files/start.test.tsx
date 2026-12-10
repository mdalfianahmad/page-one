// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { launch } from './support';

afterEach(cleanup);

test('US-003-AC1: first launch shows a start screen with New script, Open, and an empty recent list', async () => {
  await launch();
  const start = screen.getByRole('region', { name: 'Start' });
  expect(within(start).getByRole('button', { name: 'New script' })).toBeTruthy();
  expect(within(start).getByRole('button', { name: 'Open' })).toBeTruthy();
  const recent = within(start).getByRole('list', { name: 'Recent scripts' });
  expect(within(recent).queryAllByRole('listitem')).toHaveLength(0);
  expect(start.textContent).toContain('No recent scripts');
  // Nothing else is on screen yet: no editor.
  expect(document.querySelector('.script-editor')).toBeNull();
});

/** The main window entry of a Tauri configuration file. */
export function mainWindow(path: string): Record<string, unknown> {
  const conf = JSON.parse(readFileSync(path, 'utf8')) as { app: { windows: Record<string, unknown>[] } };
  const w = conf.app.windows.find((x) => x.label === 'main');
  if (!w) throw new Error('no main window');
  return w;
}

test('US-003-AC3: the main window configuration starts windowed, not full screen and not maximised', () => {
  const w = mainWindow(resolve(__dirname, '../../../src-tauri/tauri.conf.json'));
  expect(w.fullscreen ?? false).toBe(false);
  expect(w.maximized ?? false).toBe(false);
  expect(w.visible ?? true).toBe(true);
});
