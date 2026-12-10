// @vitest-environment jsdom
// US-075: a change made while the app was closed.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { A, LATE, launch, lineOf, logText, noticeTexts, settle, withScene } from './support';

afterEach(cleanup);

async function changedWhileClosed() {
  // First run: the script is open, then the app quits.
  const first = await launch({ before: (p) => p.fs.putScript(A, LATE) });
  await act(async () => first.platform.window.drop(A));
  await settle();
  await act(async () => first.platform.window.requestClose());
  await settle();
  const onDisk = withScene(first.platform.fs.textOf(A)!); // an outside tool edits the closed script
  cleanup();
  const next = await launch({ before: (p) => p.fs.putScript(A, onDisk) });
  await act(async () => next.platform.window.drop(A));
  await settle();
  return next;
}

test('US-075-AC1: a file changed while the app was closed opens showing the changed content', async () => {
  await changedWhileClosed();
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
  expect(lineOf('Maya reads page one aloud to nobody.')).toBeGreaterThan(0);
});

test('US-075-AC2: no message about the change is shown', async () => {
  const app = await changedWhileClosed();
  expect(noticeTexts(app.ctx)).toEqual([]);
  expect(await logText(app.platform)).not.toContain('outside_change_applied');
});
