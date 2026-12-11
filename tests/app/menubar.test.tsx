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
