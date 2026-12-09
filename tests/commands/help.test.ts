import { expect, test } from 'vitest';
import { buildMenus } from '../../src/app/menus';
import { commands } from '../../src/app/registries';
import { testContext } from '../support/context';

test('US-093-AC4: Help, then "Open log folder", opens the log folder in the system file manager', async () => {
  const ctx = testContext();
  const help = buildMenus(commands()).find((m) => m.id === 'help');
  expect(help?.label).toBe('Help');
  const item = help?.items.find((i) => i.label === 'Open log folder');
  expect(item).toBeDefined();
  expect(ctx.platform.shell.calls).toEqual([]);
  await item!.command.run(ctx);
  expect(ctx.platform.shell.calls).toEqual([{ op: 'openFolder', target: { area: 'log' } }]);
});
