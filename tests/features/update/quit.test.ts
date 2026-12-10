// US-006-AC5 and US-006-AC6: installing only on "Restart now" or when the writer quits, after every before-quit task.
import { expect, test } from 'vitest';
import { createQuit } from '../../../src/app/startup';
import { launch, settle, updateContext } from './support';

/** A before-quit task (like the pending save) that takes several steps to finish, recording when it finished. */
function slowTask(events: string[], name: string) {
  return async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    events.push(`${name} finished`);
  };
}

async function readyContext(events: string[]) {
  const ctx = await updateContext();
  ctx.platform.updater.offer = { version: '1.0.1', notes: '' };
  const install = ctx.platform.updater.install.bind(ctx.platform.updater);
  ctx.platform.updater.install = async () => {
    events.push('install');
    await install();
  };
  const relaunch = ctx.platform.shell.relaunch.bind(ctx.platform.shell);
  ctx.platform.shell.relaunch = async (args) => {
    events.push('relaunch');
    await relaunch(args);
  };
  const close = ctx.platform.window.close.bind(ctx.platform.window);
  ctx.platform.window.close = async () => {
    events.push('close');
    await close();
  };
  ctx.lifecycle.registerBeforeQuit('pending save', slowTask(events, 'pending save'));
  ctx.lifecycle.registerBeforeQuit('snapshot', slowTask(events, 'snapshot'));
  await launch(ctx);
  return ctx;
}

test('US-006-AC5: "Restart now" finishes every before-quit task, installs, and relaunches with the open script', async () => {
  const events: string[] = [];
  const ctx = await readyContext(events);
  ctx.lifecycle.setCurrentScriptPath('/w/Late Shift.fountain');
  expect(events).toEqual([]);
  const notice = ctx.notices.list().find((n) => n.text === 'Update ready');
  expect(notice?.action?.label).toBe('Restart now');
  notice!.action!.run();
  await settle(ctx);
  expect(events).toEqual(['pending save finished', 'snapshot finished', 'install', 'relaunch']);
  expect(ctx.platform.updater.installed).toBe('1.0.1');
  expect(ctx.platform.shell.calls).toEqual([{ op: 'relaunch', args: ['/w/Late Shift.fountain'] }]);
});

test('US-006-AC5: "Restart now" with no script open relaunches with no argument', async () => {
  const events: string[] = [];
  const ctx = await readyContext(events);
  ctx.notices.list().find((n) => n.text === 'Update ready')!.action!.run();
  await settle(ctx);
  expect(ctx.platform.shell.calls).toEqual([{ op: 'relaunch', args: [] }]);
});

test('US-006-AC5: if installing fails, nothing relaunches and the installed version keeps running', async () => {
  const events: string[] = [];
  const ctx = await readyContext(events);
  ctx.platform.updater.install = async () => {
    events.push('install');
    throw new Error('installer could not start');
  };
  ctx.notices.list().find((n) => n.text === 'Update ready')!.action!.run();
  await settle(ctx);
  expect(events).toEqual(['pending save finished', 'snapshot finished', 'install']);
  expect(ctx.platform.shell.calls).toEqual([]);
  expect(ctx.platform.window.closed).toBe(false);
  expect(ctx.notices.list().some((n) => n.tone === 'error' && n.text.includes('could not be installed'))).toBe(true);
});

test('US-006-AC6: quitting with an update ready finishes every before-quit task, then installs, then closes', async () => {
  const events: string[] = [];
  const ctx = await readyContext(events);
  await createQuit(ctx)();
  expect(events).toEqual(['pending save finished', 'snapshot finished', 'install', 'close']);
  expect(ctx.platform.updater.installed).toBe('1.0.1');
  // Quitting is not a restart: the app does not relaunch itself.
  expect(ctx.platform.shell.calls).toEqual([]);
});

test('US-006-AC6: the next launch runs the new version and finds nothing newer to install', async () => {
  const events: string[] = [];
  const ctx = await readyContext(events);
  await createQuit(ctx)();
  // The next launch, on the same disk, runs what was installed.
  const platform = ctx.platform;
  platform.updater.version = platform.updater.installed!;
  platform.updater.requests = [];
  platform.updater.downloaded = null;
  platform.clock.setWall(platform.clock.wallNow() + 2 * 24 * 3_600_000);
  const next = await updateContext({ platform });
  await launch(next);
  expect(await next.platform.updater.currentVersion()).toBe('1.0.1');
  expect(next.platform.updater.requests).toEqual(['check']);
  expect(next.notices.list()).toEqual([]);
});

test('US-006-AC6: quitting with no update ready installs nothing', async () => {
  const ctx = await updateContext();
  await launch(ctx);
  await createQuit(ctx)();
  expect(ctx.platform.updater.installed).toBeNull();
  expect(ctx.platform.window.closed).toBe(true);
});
