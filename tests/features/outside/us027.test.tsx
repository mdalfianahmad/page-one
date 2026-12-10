// @vitest-environment jsdom
// US-027-AC3, AC4: undo and an outside change.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { undoScript } from '../../../src/features/editor';
import { A, LATE, advance, editor, editorLines, lineOf, openScript, outsideWrite, withScene } from './support';

afterEach(cleanup);

test('US-027-AC4: undo reverses a change applied from outside the app as one step', async () => {
  const app = await openScript();
  const before = editorLines();
  await outsideWrite(app, withScene(LATE).replace('He drops the bag. It clinks.', 'He drops the bag.'));
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
  expect(lineOf('He drops the bag.')).toBeGreaterThan(0);
  const v = editor().view;
  await act(async () => void undoScript(v.state, v.dispatch));
  expect(editorLines()).toEqual(before); // both the added scene and the edit are gone in one step
});

test('US-027-AC3: after undoing an outside change, the next autosave writes the undone version to the file', async () => {
  const app = await openScript();
  const theirs = withScene(LATE);
  await outsideWrite(app, theirs);
  await advance(app.platform, 2000);
  expect(app.platform.fs.textOf(A)).toBe(theirs); // applied: the app writes nothing of its own
  const v = editor().view;
  await act(async () => void undoScript(v.state, v.dispatch));
  await advance(app.platform, 1000);
  expect(app.platform.fs.textOf(A)).toBe(LATE);
});
