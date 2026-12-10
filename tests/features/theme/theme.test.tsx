// @vitest-environment jsdom
// US-064-AC1: light, dark, and match-system are offered in the View menu, applied to the whole window,
// and the choice persists across launches.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { launch, settle } from '../files/support';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

async function choose(label: string) {
  const menus = screen.getByRole('navigation', { name: 'Menus' });
  fireEvent.click(within(menus).getByRole('button', { name: 'View' }));
  await act(async () => fireEvent.click(within(menus).getByRole('button', { name: label })));
  await settle();
}

const stored = async (p: Awaited<ReturnType<typeof launch>>['platform']) =>
  JSON.parse((await p.fs.appData.read('settings', 'settings.json')) ?? '{}') as Record<string, unknown>;

test('US-064-AC1: light, dark, and match-system are available; the choice is applied and persists', async () => {
  const first = await launch();
  // Match-system is the default: the stylesheet follows the operating system.
  expect(document.documentElement.dataset.theme).toBe('system');
  for (const [label, value] of [['Theme: Dark', 'dark'], ['Theme: Light', 'light'], ['Theme: Match system', 'system'], ['Theme: Dark', 'dark']] as const) {
    await choose(label);
    expect(document.documentElement.dataset.theme).toBe(value);
    expect((await stored(first.platform))['view.theme']).toBe(value);
  }
  cleanup();
  delete document.documentElement.dataset.theme;

  // Relaunch on the same settings folder: the window opens in the chosen theme.
  const second = await launch({ platform: first.platform });
  expect(document.documentElement.dataset.theme).toBe('dark');
  await choose('Theme: Light');
  cleanup();
  await launch({ platform: second.platform });
  expect(document.documentElement.dataset.theme).toBe('light');
});
