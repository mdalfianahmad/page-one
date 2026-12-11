// @vitest-environment jsdom
// File > New script… (Mod+N): the start screen's New script flow (beat source, then name and folder),
// reachable from any view, with or without a script open.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { buildMenus } from '../../../src/app/menus';
import { commands } from '../../../src/app/registries';
import { closeNewScriptPanel } from '../../../src/features/files/NewScriptPanel';
import { shortcutList } from '../../../src/features/shortcuts';
import { late, PATH, rows, switchTo } from '../outline/support';
import { openScript } from '../autocomplete/support';
import { launch, settle } from './support';

afterEach(() => {
  closeNewScriptPanel();
  cleanup();
});

const NEW = '/w/Spine.fountain';
const panel = () => screen.getByRole('region', { name: 'New script' });

async function chooseSpineAndCreate(app: Awaited<ReturnType<typeof launch>>) {
  app.platform.dialog.answers.push(NEW);
  await act(async () => fireEvent.click(within(panel()).getByRole('radio', { name: 'Story Spine' })));
  await act(async () => fireEvent.click(within(panel()).getByRole('button', { name: 'Choose name and folder' })));
  await settle();
}

test('US-010-AC1: File > New script… asks for the beat source, then the name and folder, and opens the new script', async () => {
  const app = await openScript(late, PATH);
  await switchTo('Outline');
  const file = buildMenus(commands()).find((m) => m.id === 'file')!;
  const item = file.items.find((i) => i.label === 'New script…');
  expect(item).toMatchObject({ shortcut: 'Mod+N' });
  expect(file.items[0]!.label).toBe('New script…');
  await act(async () => void (await item!.command.run(app.ctx)));
  await chooseSpineAndCreate(app);
  expect(screen.queryByRole('region', { name: 'New script' })).toBeNull();
  expect(app.platform.fs.textOf(NEW)).toContain('## Once upon a time');
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(NEW);
  // The Outline now shows the new script's seven empty beats.
  expect(rows().filter((r) => r.dataset.beat).length).toBe(7);
});

test('US-010-AC1: Mod+N opens New script from any view, with no script open; Esc closes it and nothing is created', async () => {
  const app = await launch();
  await switchTo('Title Page');
  await act(async () => void fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true }));
  await settle();
  expect(within(panel()).getByRole('radio', { name: 'Free' })).toBeTruthy();
  await act(async () => void fireEvent.keyDown(panel(), { key: 'Escape' }));
  expect(screen.queryByRole('region', { name: 'New script' })).toBeNull();
  expect(app.ctx.lifecycle.currentScriptPath()).toBeNull();
  await act(async () => void fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true }));
  await settle();
  await chooseSpineAndCreate(app);
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(NEW);
});

test('US-092-AC3: New script is in the keyboard shortcut list as ⌘N on macOS and Ctrl+N on Windows', () => {
  expect(shortcutList(commands(), 'macos')).toContainEqual({ label: 'New script…', keys: '⌘N', menu: 'file' });
  expect(shortcutList(commands(), 'windows')).toContainEqual({ label: 'New script…', keys: 'Ctrl+N', menu: 'file' });
});
