// @vitest-environment jsdom
// US-006-AC3: typing, saving, and outside-change reading continue while an update downloads.
// The editor, save scheduler, and change detector are built later (W-C, S4); this drives the same
// drivers they use (fs.writeAtomic, fs.watch, fs.read) and a text field, during a real in-flight download.
import { afterEach, expect, test } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { featureFor } from '../../../src/features/update';
import type { FileEvent } from '../../../src/platform/types';
import { launch, settle, until, updateContext } from './support';

afterEach(cleanup);

test('US-006-AC3: during the download the writer types, the script saves, and an outside change is read', async () => {
  const ctx = await updateContext();
  const path = '/w/late-shift.fountain';
  ctx.platform.fs.putScript(path, 'INT. DINER - NIGHT\n');
  ctx.lifecycle.setCurrentScriptPath(path);
  ctx.platform.updater.offer = { version: '1.0.1', notes: '' };
  let finish!: () => void;
  ctx.platform.updater.download = (offer) => {
    ctx.platform.updater.requests.push('download');
    return new Promise<void>((resolve) => (finish = () => {
      ctx.platform.updater.downloaded = offer.version;
      resolve();
    }));
  };
  render(<textarea aria-label="page" />);
  const page = screen.getByLabelText('page') as HTMLTextAreaElement;
  page.focus();

  await launch(ctx, { settle: false });
  await until(() => featureFor(ctx).state().kind === 'downloading');
  expect(featureFor(ctx).state()).toEqual({ kind: 'downloading', version: '1.0.1' });

  // Typing.
  fireEvent.change(page, { target: { value: 'INT. DINER - NIGHT\n\nMara pours coffee.' } });
  expect(page.value).toBe('INT. DINER - NIGHT\n\nMara pours coffee.');
  expect(document.activeElement).toBe(page);

  // Saving.
  await ctx.platform.fs.writeAtomic(path, page.value);
  expect(ctx.platform.fs.textOf(path)).toBe('INT. DINER - NIGHT\n\nMara pours coffee.');

  // Outside-change reloading: the watcher reports the change and the new text is read.
  const events: FileEvent[] = [];
  const unwatch = await ctx.platform.fs.watch(path, (e) => events.push(e));
  ctx.platform.fs.outsideWrite(path, 'INT. DINER - NIGHT\n\nMara pours coffee. Joe waits.\n');
  expect(events.length).toBeGreaterThan(0);
  expect(new TextDecoder().decode(await ctx.platform.fs.read(path))).toBe('INT. DINER - NIGHT\n\nMara pours coffee. Joe waits.\n');
  unwatch();

  // Before-quit tasks (the pending save) are not held up by the download.
  let saved = false;
  ctx.lifecycle.registerBeforeQuit('pending save', async () => void (saved = true));
  expect(await ctx.lifecycle.runBeforeQuit()).toEqual([]);
  expect(saved).toBe(true);

  // Still downloading throughout; then it completes and becomes ready.
  expect(featureFor(ctx).state()).toEqual({ kind: 'downloading', version: '1.0.1' });
  finish();
  await settle(ctx);
  expect(featureFor(ctx).state()).toEqual({ kind: 'ready', version: '1.0.1' });
});
