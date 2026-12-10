// US-008-AC3 and US-008-AC4: Help → "Check for updates" and the installed version.
import { expect, test } from 'vitest';
import { buildMenus } from '../../../src/app/menus';
import { commands } from '../../../src/app/registries';
import type { AppContext } from '../../../src/app/types';
import { DriverError } from '../../../src/platform/types';
import { launch, settle, updateContext } from './support';

const help = () => buildMenus(commands()).find((m) => m.id === 'help')!;
const item = (label: string | RegExp) => help().items.find((i) => (typeof label === 'string' ? i.label === label : label.test(i.label)));

async function chooseCheck(ctx: AppContext) {
  const check = item('Check for updates');
  expect(check).toBeDefined();
  await check!.command.run(ctx);
  await settle(ctx);
}

test('US-008-AC3: "Check for updates" reports "You have the latest version (1.0.1)"', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.version = '1.0.1';
  await launch(ctx);
  await chooseCheck(ctx);
  expect(ctx.notices.list().map((n) => n.text)).toEqual(['You have the latest version (1.0.1)']);
});

test('US-008-AC3: "Check for updates" reports "Update ready" once the newer version is downloaded', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.offer = { version: '1.0.2', notes: '' };
  await launch(ctx);
  await chooseCheck(ctx);
  expect(ctx.notices.list().map((n) => n.text)).toEqual(['Update ready']);
  expect(ctx.platform.updater.downloaded).toBe('1.0.2');
});

test('US-008-AC3: "Check for updates" reports "Could not check" with the cause', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.offer = new DriverError('network', 'no internet connection');
  await launch(ctx);
  await chooseCheck(ctx);
  expect(ctx.notices.list().map((n) => n.text)).toEqual(['Could not check for updates: no internet connection']);
  expect(ctx.notices.list()[0]!.tone).toBe('error');
  expect(ctx.platform.updater.downloaded).toBeNull();
});

test('US-008-AC3: a download that fails after a manual check reports "Could not check" with the cause', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.offer = { version: '1.0.2', notes: '' };
  ctx.platform.updater.downloadError = new DriverError('signature', 'signature does not match the public key');
  await launch(ctx);
  await chooseCheck(ctx);
  expect(ctx.notices.list().map((n) => n.text)).toEqual(['Could not check for updates: signature does not match the public key']);
});

test('US-008-AC4: the Help menu shows the installed version number', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.version = '3.4.5';
  await launch(ctx);
  const version = item(/^Version /);
  expect(version?.label).toBe('Version 3.4.5');
});
