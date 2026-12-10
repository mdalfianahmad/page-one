// @vitest-environment jsdom
// US-073: an outside change appears in the open script by itself.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { undoScript, redoScript } from '../../../src/features/editor';
import {
  A,
  LATE,
  NEW_SCENE,
  advance,
  cursorId,
  editor,
  editorLines,
  lineIds,
  lineOf,
  logText,
  noticeTexts,
  openScript,
  outsideWrite,
  placeAtEnd,
  settle,
  typeText,
  withScene,
} from './support';

afterEach(cleanup);

test('US-073-AC1: a scene appended outside appears with no prompt, using at most 300 ms of timers (150 settle + 50 re-read)', async () => {
  const app = await openScript();
  const before = editorLines();
  await act(async () => app.platform.fs.outsideWrite(A, withScene(LATE)));
  await settle();
  await advance(app.platform, 150); // settle, then the first read
  await advance(app.platform, 49); // the stable re-read is not due yet
  expect(editorLines()).toEqual(before);
  await advance(app.platform, 1); // 150 + 50 ms of timers in all
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
  expect(lineOf('Maya reads page one aloud to nobody.')).toBe(lineOf('INT. ROOF - DAWN') + 1);
  expect(editorLines().length).toBe(before.length + 2);
  expect(noticeTexts(app.ctx)).toEqual([]);
  expect(document.querySelector('dialog, [aria-modal="true"], [role="dialog"]')).toBeNull();
  expect(await logText(app.platform)).toContain('outside_change_applied');
});

test('US-073-AC1: an outside change is paragraph-level edits in one transaction: unchanged blocks keep their identity', async () => {
  const app = await openScript();
  const blocksBefore = editor().model().blocks;
  let transactions = 0;
  const view = editor().view;
  const dispatch = view.props.dispatchTransaction!;
  view.setProps({ dispatchTransaction: (tr) => (tr.docChanged && transactions++, dispatch.call(view, tr)) });
  await outsideWrite(app, withScene(LATE).replace('Rows of machines hum.', 'Rows of machines hum loudly.'));
  expect(transactions).toBe(1);
  const after = editor().model().blocks;
  const changed = after.filter((b) => !blocksBefore.includes(b));
  // Only the edited paragraph and the two new lines are new blocks; every other block is the same object.
  expect(changed.length).toBe(3);
  expect(blocksBefore.filter((b) => !after.includes(b)).length).toBe(1);
  expect(app.platform.fs.textOf(A)).toBe(withScene(LATE).replace('Rows of machines hum.', 'Rows of machines hum loudly.'));
});

test('US-073-AC2: the cursor stays in the same element when that element still exists', async () => {
  const app = await openScript();
  const line = lineOf('He drops the bag. It clinks.');
  placeAtEnd(line);
  const id = cursorId();
  const offset = editor().view.state.selection.$head.parentOffset;
  await outsideWrite(app, withScene(LATE).replace('Rows of machines hum.', 'Rows of machines hum, all of them.'));
  expect(cursorId()).toBe(id);
  expect(editor().view.state.selection.$head.parentOffset).toBe(offset);
});

test('US-073-AC2: when the cursor element is removed, the cursor moves to the nearest surviving element above', async () => {
  const app = await openScript();
  placeAtEnd(lineOf('He drops the bag. It clinks.'));
  const above = lineIds()[lineOf('I said eleven-ish.')];
  await outsideWrite(app, LATE.replace('He drops the bag. It clinks.\n\n', ''));
  expect(lineOf('He drops the bag. It clinks.')).toBe(-1);
  expect(cursorId()).toBe(above);
});

test('US-073-AC4: the outside change is one undo step', async () => {
  const app = await openScript();
  const before = editorLines();
  await outsideWrite(app, withScene(LATE).replace('Rows of machines hum.', 'Rows of machines hum loudly.'));
  const after = editorLines();
  expect(after).not.toEqual(before);
  const v = editor().view;
  await act(async () => void undoScript(v.state, v.dispatch));
  expect(editorLines()).toEqual(before);
  await act(async () => void redoScript(v.state, v.dispatch));
  expect(editorLines()).toEqual(after);
});

test('US-073-AC5: each way an outside tool writes (in place, temporary file then rename, delete then recreate) is applied', async () => {
  const app = await openScript();
  const fs = app.platform.fs;
  const step = async (text: string, events: ('modify' | 'rename' | 'remove' | 'create')[], wait = true) => {
    for (const kind of events) {
      if (kind === 'remove') await act(async () => fs.outsideRemove(A));
      else if (kind === 'create') await act(async () => fs.outsideWrite(A, text));
      else {
        await act(async () => void fs.putScript(A, text));
        await act(async () => app.emit(kind));
      }
    }
    await settle();
    if (wait) {
      await advance(app.platform, 150);
      await advance(app.platform, 50);
    }
  };
  await step(LATE.replace('Rows of machines hum.', 'In place.'), ['modify']);
  expect(lineOf('In place. One dryer thumps, off balance.')).toBeGreaterThan(0);
  await step(LATE.replace('Rows of machines hum.', 'Renamed over.'), ['rename']);
  expect(lineOf('Renamed over. One dryer thumps, off balance.')).toBeGreaterThan(0);
  await step(LATE.replace('Rows of machines hum.', 'Recreated.'), ['remove', 'create']);
  expect(noticeTexts(app.ctx)).toEqual([]);
  expect(lineOf('Recreated. One dryer thumps, off balance.')).toBeGreaterThan(0);
  expect(lineOf('Renamed over. One dryer thumps, off balance.')).toBe(-1);
});

test('US-073-AC6: a missed file event is caught up when the window comes to the front', async () => {
  const app = await openScript();
  await act(async () => void app.platform.fs.putScript(A, withScene(LATE))); // no event reaches the app
  await advance(app.platform, 1000);
  expect(lineOf('INT. ROOF - DAWN')).toBe(-1);
  await act(async () => app.platform.window.focus(true));
  await settle();
  await advance(app.platform, 150);
  await advance(app.platform, 50);
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
});

test('US-073-AC7: the app does not react to its own save', async () => {
  const app = await openScript();
  placeAtEnd(lineOf('He drops the bag. It clinks.'));
  await typeText(' Loudly.');
  await advance(app.platform, 1000);
  const saved = app.platform.fs.textOf(A)!;
  expect(saved).toContain('It clinks. Loudly.');
  const v = editor().view;
  const doc = v.state.doc;
  const sel = v.state.selection;
  const callsBefore = app.calls.length;
  // The native watcher reports the app's own write.
  await outsideWrite(app, saved);
  expect(v.state.doc).toBe(doc);
  expect(v.state.selection.eq(sel)).toBe(true);
  expect(app.calls.slice(callsBefore)).toEqual([]); // no snapshot, no recovery file, no write
  expect(await logText(app.platform)).not.toContain('outside_change_applied');
});

test('US-073-AC8: a file caught mid-write is never applied; it is applied once two reads 50 ms apart match', async () => {
  const app = await openScript();
  const full = withScene(LATE);
  const half = full.slice(0, full.indexOf(NEW_SCENE) + 10);
  const fs = app.platform.fs;
  await act(async () => fs.outsideWrite(A, half));
  await settle();
  await advance(app.platform, 150); // first read: half
  await act(async () => void fs.putScript(A, full)); // the tool is still writing; no event yet
  await advance(app.platform, 50); // second read differs: not applied, the wait restarts
  expect(lineOf('INT. ROOF - DAWN')).toBe(-1);
  expect(editorLines().some(([, t]) => t.startsWith('INT. ROOF'))).toBe(false);
  await advance(app.platform, 150);
  await advance(app.platform, 50);
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
  expect(lineOf('Maya reads page one aloud to nobody.')).toBeGreaterThan(0);
});
