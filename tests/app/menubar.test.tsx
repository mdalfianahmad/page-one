// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { MenuBar } from '../../src/app/MenuBar';
import { buildMenus } from '../../src/app/menus';
import { commands } from '../../src/app/registries';
import { formatShortcut } from '../../src/features/shortcuts';
import { testContext } from '../support/context';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test('UI: menus show each shortcut the way the platform writes it (⌘S on macOS, Ctrl+S on Windows), never "Mod+"', async () => {
  for (const [os, save] of [['macos', '⌘S'], ['windows', 'Ctrl+S'], ['linux', 'Ctrl+S']] as const) {
    const ctx = testContext();
    ctx.platform.window.osName = os;
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const menus = buildMenus(commands());
    await act(async () => root.render(<MenuBar menus={menus} ctx={ctx} />));
    for (const menu of menus) {
      const button = [...host.querySelectorAll<HTMLButtonElement>('.menu-button')].find((b) => b.textContent === menu.label)!;
      await act(async () => button.click());
      const shown = [...host.querySelectorAll('.menu-item')].map((li) => [li.firstChild?.textContent, li.querySelector('kbd')?.textContent ?? null]);
      expect(shown).toEqual(menu.items.map((i) => [i.label, i.shortcut ? formatShortcut(i.shortcut, os) : null]));
      expect(host.textContent).not.toContain('Mod+');
      await act(async () => button.click());
    }
    const file = [...host.querySelectorAll<HTMLButtonElement>('.menu-button')].find((b) => b.textContent === 'File')!;
    await act(async () => file.click());
    const saveItem = [...host.querySelectorAll('.menu-item')].find((b) => b.firstChild?.textContent === 'Save now')!;
    expect(saveItem.querySelector('kbd')!.textContent).toBe(save);
    await act(async () => root.unmount());
    host.remove();
  }
});

async function mountMenus() {
  const ctx = testContext();
  const host = document.createElement('div');
  const outside = document.createElement('button');
  outside.textContent = 'Outside';
  let outsideClicks = 0;
  outside.addEventListener('click', () => outsideClicks++);
  document.body.append(host, outside);
  const root = createRoot(host);
  await act(async () => root.render(<MenuBar menus={buildMenus(commands())} ctx={ctx} />));
  const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('.menu-button')].find((b) => b.textContent === label)!;
  const openList = () => host.querySelector('.menu-list');
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
    outside.remove();
  };
  return { host, outside, button, openList, clicks: () => outsideClicks, done };
}

test('US-092-AC4: an open menu closes when the writer clicks outside it, and the click still lands', async () => {
  const m = await mountMenus();
  await act(async () => m.button('File').click());
  expect(m.openList()).not.toBeNull();
  // A click inside the open list's own padding keeps it open.
  await act(async () => m.openList()!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
  expect(m.openList()).not.toBeNull();
  await act(async () => {
    m.outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    m.outside.click();
  });
  expect(m.openList()).toBeNull();
  expect(m.clicks()).toBe(1);
  // Clicking another menu's button switches menus rather than closing both.
  await act(async () => m.button('File').click());
  await act(async () => {
    m.button('Edit').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    m.button('Edit').click();
  });
  expect(m.button('Edit').getAttribute('aria-expanded')).toBe('true');
  expect(m.button('File').getAttribute('aria-expanded')).toBe('false');
  await m.done();
});

test('US-092-AC4: Escape closes the open menu and returns focus to its button; focus leaving the menus closes it', async () => {
  const m = await mountMenus();
  await act(async () => m.button('View').click());
  const first = m.openList()!.querySelector<HTMLButtonElement>('.menu-item')!;
  first.focus();
  await act(async () => first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(m.openList()).toBeNull();
  expect(document.activeElement).toBe(m.button('View'));
  await act(async () => m.button('View').click());
  m.button('View').focus();
  await act(async () => m.outside.focus());
  expect(m.openList()).toBeNull();
  await m.done();
});

test('US-092-AC4: Escape closes a menu opened by mouse even when focus never moved into the menus (WebKit)', async () => {
  const m = await mountMenus();
  m.outside.focus();
  await act(async () => m.button('Edit').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  m.outside.focus(); // WebKit on macOS does not focus a clicked button
  expect(m.openList()).not.toBeNull();
  await act(async () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(m.openList()).toBeNull();
  await m.done();
});
