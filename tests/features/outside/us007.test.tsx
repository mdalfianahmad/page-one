// @vitest-environment jsdom
// US-007-AC1: a change missed while asleep is applied when the window next gains focus.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { A, LATE, advance, editor, lineOf, openScript, settle, withScene } from './support';

afterEach(cleanup);

test('US-007-AC1: a file changed while the app could not see events is applied when the window next gains focus', async () => {
  const app = await openScript();
  await act(async () => app.platform.window.focus(false)); // the machine goes to sleep
  app.platform.clock.setWall(app.platform.clock.wallNow() + 3_600_000);
  await act(async () => void app.platform.fs.putScript(A, withScene(LATE))); // changed with no event
  await advance(app.platform, 5000);
  expect(lineOf('INT. ROOF - DAWN')).toBe(-1);
  await act(async () => app.platform.window.focus(true));
  await settle();
  await advance(app.platform, 150);
  await advance(app.platform, 50);
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
});

test('US-007-AC1: gaining focus with no change on disk changes nothing', async () => {
  const app = await openScript();
  const doc = editor().view.state.doc;
  await act(async () => app.platform.window.focus(true));
  await settle();
  await advance(app.platform, 1000);
  expect(editor().view.state.doc).toBe(doc);
  expect(app.calls).toEqual([]);
});
