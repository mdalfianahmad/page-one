// The automatic update state machine (US-006, US-008-AC2), on the fake updater and the fake clock.
import { expect, test } from 'vitest';
import { DriverError } from '../../../src/platform/types';
import { featureFor, STATE_FILE } from '../../../src/features/update';
import { DAY, HOUR, T0, launch, logText, noticeTexts, settle, until, updateContext } from './support';

const offer = (version: string) => ({ version, notes: '' });
const lastCheck = async (ctx: Awaited<ReturnType<typeof updateContext>>) => {
  const text = await ctx.platform.fs.appData.read('settings', STATE_FILE);
  return text === null ? null : (JSON.parse(text) as { lastCheck: number | null }).lastCheck;
};

test('US-006-AC1: installed 1.0.0, source reports 1.0.1: a check at launch, a background download, then "Update ready"', async () => {
  const ctx = await updateContext();
  ctx.platform.updater.version = '1.0.0';
  ctx.platform.updater.offer = offer('1.0.1');
  expect(ctx.platform.updater.requests).toEqual([]);
  await launch(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check', 'download']);
  expect(ctx.platform.updater.downloaded).toBe('1.0.1');
  expect(ctx.platform.updater.installed).toBeNull();
  const ready = ctx.notices.list().find((n) => n.text === 'Update ready');
  expect(ready).toBeDefined();
  expect(ready!.action?.label).toBe('Restart now');
  expect(featureFor(ctx).state()).toEqual({ kind: 'ready', version: '1.0.1' });
});

test('US-006-AC2: the 24-hour rule uses the stored wall-clock time, at launch and hourly while open', async () => {
  const ctx = await updateContext();
  // The last completed check was 1 hour ago: not due at launch.
  await ctx.platform.fs.appData.write('settings', STATE_FILE, JSON.stringify({ lastCheck: T0 - HOUR, dismissed: [] }));
  await launch(ctx);
  expect(ctx.platform.updater.requests).toEqual([]);
  // Hourly re-evaluation: still not due 22 hours later (23 hours since the last check).
  for (let h = 0; h < 22; h += 1) {
    ctx.platform.clock.advance(HOUR);
    await settle(ctx);
  }
  expect(ctx.platform.updater.requests).toEqual([]);
  // At 24 hours since the last check, the hourly evaluation checks.
  ctx.platform.clock.advance(HOUR);
  await settle(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check']);
  // The completed check stores the current wall-clock time.
  expect(await lastCheck(ctx)).toBe(ctx.platform.clock.wallNow());
});

test('US-006-AC2: a stored time in the future counts as due at launch', async () => {
  const ctx = await updateContext();
  await ctx.platform.fs.appData.write('settings', STATE_FILE, JSON.stringify({ lastCheck: T0 + 3 * DAY, dismissed: [] }));
  await launch(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check']);
  expect(await lastCheck(ctx)).toBe(T0);
});

test('US-006-AC2: on wake (the window gains focus) the rule is evaluated against the wall clock', async () => {
  const ctx = await updateContext();
  await launch(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check']);
  // Asleep for 30 hours: the timer clock did not move, the wall clock did.
  ctx.platform.clock.setWall(T0 + 30 * HOUR);
  ctx.platform.window.focus(true);
  await settle(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check', 'check']);
  // Waking again soon after does not check again.
  ctx.platform.clock.setWall(T0 + 31 * HOUR);
  ctx.platform.window.focus(true);
  await settle(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check', 'check']);
});

test('US-006-AC4: with an update ready the app never quits, restarts, or installs by itself', async () => {
  const ctx = await updateContext();
  ctx.platform.updater.offer = offer('1.0.1');
  ctx.lifecycle.setCurrentScriptPath('/w/late-shift.fountain');
  await launch(ctx);
  expect(featureFor(ctx).state().kind).toBe('ready');
  for (let d = 0; d < 7 * 24; d += 1) {
    ctx.platform.clock.advance(HOUR);
    if (d % 10 === 0) ctx.platform.window.focus(true);
    await settle(ctx);
  }
  expect(ctx.platform.updater.installed).toBeNull();
  expect(ctx.platform.shell.calls).toEqual([]);
  expect(ctx.platform.window.closed).toBe(false);
  expect(featureFor(ctx).state()).toEqual({ kind: 'ready', version: '1.0.1' });
});

test('US-006-AC8: an update that fails signature verification is discarded; the log has the version and the error', async () => {
  const ctx = await updateContext();
  ctx.platform.updater.offer = offer('1.0.1');
  ctx.platform.updater.downloadError = new DriverError('signature', 'signature verification failed: key mismatch');
  await launch(ctx);
  expect(ctx.platform.updater.downloaded).toBeNull();
  expect(featureFor(ctx).state()).toEqual({ kind: 'idle' });
  expect(noticeTexts(ctx)).toEqual([]);
  const log = await logText(ctx);
  expect(log).toMatch(/update_install result=failed version=1\.0\.1 error="signature verification failed: key mismatch"/);
  // Quitting installs nothing: the installed version stays.
  await ctx.lifecycle.runAtQuit();
  expect(ctx.platform.updater.installed).toBeNull();
});

test('US-006-AC9: latest.json reporting an equal or lower version does nothing', async () => {
  for (const reported of ['1.0.0', '0.9.9', '0.10.0']) {
    const ctx = await updateContext();
    ctx.platform.updater.version = '1.0.0';
    ctx.platform.updater.offer = offer(reported);
    await launch(ctx);
    expect(ctx.platform.updater.requests, reported).toEqual(['check']);
    expect(ctx.platform.updater.downloaded, reported).toBeNull();
    expect(noticeTexts(ctx), reported).toEqual([]);
    await ctx.lifecycle.runAtQuit();
    expect(ctx.platform.updater.installed, reported).toBeNull();
  }
});

test('US-006-AC10: offline, unreachable, or malformed latest.json: nothing shown, cause logged, next check as scheduled', async () => {
  const causes = [
    new DriverError('network', 'error sending request: dns error: no internet connection'),
    new DriverError('network', 'endpoint unreachable: connection refused'),
    new DriverError('malformed', 'failed to deserialize latest.json: missing field `platforms`'),
  ];
  for (const cause of causes) {
    const ctx = await updateContext();
    await ctx.platform.fs.appData.write('settings', STATE_FILE, JSON.stringify({ lastCheck: T0 - 2 * DAY, dismissed: [] }));
    ctx.platform.updater.offer = cause;
    await launch(ctx);
    expect(ctx.platform.updater.requests).toEqual(['check']);
    expect(noticeTexts(ctx)).toEqual([]);
    expect(await logText(ctx)).toContain(`update_check result=failed error="${cause.message}"`);
    // The failed check is not a completed one: the stored time is unchanged and the next hourly evaluation checks again.
    expect(await lastCheck(ctx)).toBe(T0 - 2 * DAY);
    ctx.platform.updater.offer = null;
    ctx.platform.clock.advance(HOUR);
    await settle(ctx);
    expect(ctx.platform.updater.requests).toEqual(['check', 'check']);
    expect(await lastCheck(ctx)).toBe(T0 + HOUR);
  }
});

test('US-006-AC11: an interrupted download leaves the installed version, is never installed, and the next check starts again', async () => {
  for (const interruption of [
    new DriverError('network', 'connection lost during download'),
    new DriverError('cancelled', 'download cancelled: the app quit'),
  ]) {
    const ctx = await updateContext();
    ctx.platform.updater.offer = offer('1.0.1');
    ctx.platform.updater.downloadError = interruption;
    await launch(ctx);
    expect(ctx.platform.updater.downloaded).toBeNull();
    expect(featureFor(ctx).state()).toEqual({ kind: 'idle' });
    expect(noticeTexts(ctx)).toEqual([]);
    expect(await logText(ctx)).toContain(`error="${interruption.message}"`);
    // Quitting now installs nothing.
    await ctx.lifecycle.runAtQuit();
    expect(ctx.platform.updater.installed).toBeNull();
    // The next evaluation checks and downloads from the start, and only a complete download becomes ready.
    ctx.platform.updater.downloadError = null;
    ctx.platform.clock.advance(HOUR);
    await settle(ctx);
    expect(ctx.platform.updater.requests).toEqual(['check', 'download', 'check', 'download']);
    expect(featureFor(ctx).state()).toEqual({ kind: 'ready', version: '1.0.1' });
  }
});

test('US-006-AC11: a download cut off by quitting is never installed by that quit', async () => {
  const ctx = await updateContext();
  ctx.platform.updater.offer = offer('1.0.1');
  let fail!: (e: unknown) => void;
  ctx.platform.updater.download = () => {
    ctx.platform.updater.requests.push('download');
    return new Promise<void>((_, reject) => (fail = reject));
  };
  await launch(ctx, { settle: false });
  await until(() => featureFor(ctx).state().kind === 'downloading');
  expect(featureFor(ctx).state()).toEqual({ kind: 'downloading', version: '1.0.1' });
  const quitting = ctx.lifecycle.runAtQuit();
  fail(new DriverError('cancelled', 'app quit'));
  await quitting;
  await settle(ctx);
  expect(ctx.platform.updater.installed).toBeNull();
});

test('US-008-AC2: with "Update automatically" off, no request is ever made unless the writer chooses "Check for updates"', async () => {
  const ctx = await updateContext({ automatic: false });
  ctx.platform.updater.offer = offer('1.0.1');
  await launch(ctx);
  for (let h = 0; h < 72; h += 1) {
    ctx.platform.clock.advance(HOUR);
    ctx.platform.window.focus(true);
    await settle(ctx);
  }
  ctx.platform.clock.setWall(T0 + 30 * DAY);
  ctx.platform.window.focus(true);
  await settle(ctx);
  expect(ctx.platform.updater.requests).toEqual([]);
  // The writer chooses "Check for updates".
  const report = await featureFor(ctx).checkNow();
  expect(report.kind).toBe('ready');
  expect(ctx.platform.updater.requests).toEqual(['check', 'download']);
});
