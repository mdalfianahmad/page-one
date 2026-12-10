// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { buildMenus } from '../../../src/app/menus';
import { commands } from '../../../src/app/registries';
import { testContext } from '../../support/context';

test('US-092-AC3: the Help menu has "Keyboard shortcuts", which shows the list for the platform', async () => {
  const ctx = testContext();
  ctx.platform.window.osName = 'windows';
  const help = buildMenus(commands()).find((m) => m.id === 'help');
  const item = help?.items.find((i) => i.label === 'Keyboard shortcuts');
  expect(item).toBeDefined();
  await item!.command.run(ctx);
  const region = document.querySelector('[role="region"][aria-label="Keyboard shortcuts"]');
  expect(region).not.toBeNull();
  expect(region!.textContent).toContain('Ctrl+Shift+F');
  expect(region!.textContent).not.toContain('⌘');
});
