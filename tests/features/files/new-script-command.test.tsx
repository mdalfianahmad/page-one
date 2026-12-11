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
import { editor, launch, settle } from './support';

afterEach(() => {
  closeNewScriptPanel();
  cleanup();
});

const NEW = '/w/Spine.fountain';
const panel = () => screen.getByRole('region', { name: 'New script' });
const pressedView = () =>
  within(screen.getByRole('group', { name: 'View' }))
    .getAllByRole('button')
    .find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent;

/** US-010-AC4 as the writer sees it: the Script view, the cursor in an empty Scene Heading, the visible editor focused. */
function expectScriptViewAtEmptyHeading() {
  expect(pressedView()).toBe('Script');
  const script = screen.getByRole('region', { name: 'Script' });
  const ed = editor();
  expect(script.contains(ed.view.dom)).toBe(true);
  expect(ed.view.dom.closest('[hidden]')).toBeNull();
  const line = ed.view.state.selection.$head.parent;
  expect(line.attrs.type).toBe('scene_heading');
  expect(line.textContent).toBe('');
  expect(document.activeElement).toBe(ed.view.dom);
}

async function chooseSpineAndCreate(app: Awaited<ReturnType<typeof launch>>) {
  app.platform.dialog.answers.push(NEW);
  await act(async () => fireEvent.click(within(panel()).getByRole('radio', { name: 'Story Spine' })));
  await act(async () => fireEvent.click(within(panel()).getByRole('button', { name: 'Choose name and folder' })));
  await settle();
}

test('US-010-AC1: File > New script… asks for the beat source, then the name and folder, and opens the new script in the Script view', async () => {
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
  // US-010-AC4: the new script opens in the Script view; its seven empty beats are in the Outline.
  expect(screen.getByRole('region', { name: 'Script' })).toBeTruthy();
  expect(pressedView()).toBe('Script');
  await switchTo('Outline');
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

for (const view of ['Outline', 'Title Page'] as const) {
  test(`US-010-AC4: New script from the ${view} empty state opens the Script view with the cursor in an empty Scene Heading`, async () => {
    const app = await launch();
    await switchTo(view);
    app.platform.dialog.answers.push(NEW);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'New script' })));
    await act(async () => fireEvent.click(screen.getByRole('radio', { name: 'Story Spine' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Choose name and folder' })));
    await settle();
    expect(app.ctx.lifecycle.currentScriptPath()).toBe(NEW);
    expectScriptViewAtEmptyHeading();
  });

  test(`US-010-AC4: Mod+N from the ${view} of an open script opens the new script in the Script view with the cursor in an empty Scene Heading`, async () => {
    const app = await openScript(late, PATH);
    await switchTo(view);
    await act(async () => void fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true }));
    await settle();
    await chooseSpineAndCreate(app);
    expect(app.ctx.lifecycle.currentScriptPath()).toBe(NEW);
    expect(screen.queryByRole('region', { name: 'New script' })).toBeNull();
    expectScriptViewAtEmptyHeading();
  });
}

test('US-010-AC4: Mod+N from the Script view of an open script keeps the Script view, cursor in an empty Scene Heading', async () => {
  const app = await openScript(late, PATH);
  await switchTo('Script');
  await act(async () => void fireEvent.keyDown(document.body, { key: 'n', ctrlKey: true }));
  await settle();
  await chooseSpineAndCreate(app);
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(NEW);
  expectScriptViewAtEmptyHeading();
});
