// @vitest-environment jsdom
// US-009: on a platform marked fallback, check as usual, download nothing, and point to the release page.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NoticeRegion } from '../../../src/ui/notices/NoticeRegion';
import { featureFor } from '../../../src/features/update';
import { DAY, launch, settle, updateContext } from './support';

afterEach(cleanup);

async function fallbackContext() {
  const ctx = await updateContext();
  ctx.platform.updater.fallback = true;
  ctx.platform.updater.version = '1.0.0';
  ctx.platform.updater.offer = { version: '1.0.1', notes: '' };
  return ctx;
}

test('US-009-AC1: on a fallback platform the app checks as in US-006 and downloads nothing', async () => {
  const ctx = await fallbackContext();
  await launch(ctx);
  expect(ctx.platform.updater.requests).toEqual(['check']);
  expect(ctx.platform.updater.downloaded).toBeNull();
  expect(featureFor(ctx).state()).toEqual({ kind: 'available', version: '1.0.1' });
  // Nothing to install at quit either.
  await ctx.lifecycle.runAtQuit();
  expect(ctx.platform.updater.installed).toBeNull();
  expect(ctx.notices.list().some((n) => n.text === 'Update ready')).toBe(false);
});

test('US-009-AC2: a notice names the newer version and links to its release page', async () => {
  const ctx = await fallbackContext();
  await launch(ctx);
  const notice = ctx.notices.list().find((n) => n.text.includes('1.0.1'));
  expect(notice?.text).toBe('Page One 1.0.1 is available. Download it from the release page.');
  expect(notice?.action?.label).toBe('Release page');
  expect(ctx.platform.shell.calls).toEqual([]);
  notice!.action!.run();
  await settle(ctx);
  expect(ctx.platform.shell.calls).toEqual([{ op: 'openReleasePage', version: '1.0.1' }]);
});

test('US-009-AC3: the notice can be dismissed and does not come back for that version, even after relaunch', async () => {
  const ctx = await fallbackContext();
  render(<NoticeRegion store={ctx.notices} />);
  await act(async () => void (await launch(ctx)));
  const close = screen.getByRole('button', { name: /Dismiss notice: Page One 1\.0\.1 is available/ });
  await act(async () => {
    fireEvent.click(close);
    await settle(ctx);
  });
  expect(ctx.notices.list()).toEqual([]);

  // The next daily check finds the same version: no notice.
  await act(async () => {
    ctx.platform.clock.advance(DAY + 1);
    await settle(ctx);
  });
  expect(ctx.platform.updater.requests).toEqual(['check', 'check']);
  expect(ctx.notices.list()).toEqual([]);

  // Next launch on the same disk: still no notice for 1.0.1.
  ctx.platform.clock.setWall(ctx.platform.clock.wallNow() + 2 * DAY);
  const next = await updateContext({ platform: ctx.platform });
  await launch(next);
  expect(next.notices.list()).toEqual([]);

  // A newer version is announced again.
  ctx.platform.updater.offer = { version: '1.0.2', notes: '' };
  ctx.platform.clock.setWall(ctx.platform.clock.wallNow() + 2 * DAY);
  const later = await updateContext({ platform: ctx.platform });
  await launch(later);
  expect(later.notices.list().map((n) => n.text)).toEqual(['Page One 1.0.2 is available. Download it from the release page.']);
});
