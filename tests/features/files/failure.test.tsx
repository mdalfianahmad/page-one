// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { commands } from '../../../src/app/registries';
import { fixtureText } from '../../support/fixtures';
import { advance, editor, editorLines, launch, logText, noticeTexts, placeAtEnd, settle, typeText } from './support';

afterEach(cleanup);

const A = '/w/late-shift.fountain';
const late = fixtureText('late-shift.fountain');

async function openA() {
  const app = await launch({ before: (p) => p.fs.putScript(A, late) });
  await act(async () => app.platform.window.drop(A));
  await settle();
  placeAtEnd(editorLines().findIndex(([type]) => type === 'action'));
  return app;
}

type App = Awaited<ReturnType<typeof openA>>;

/** A failing save: the document stays open and editable, a notice and a log line name the path and OS text, and it retries every 10 s. */
async function failingSave(app: App, kind: 'disk_full' | 'permission', os: string) {
  await typeText(' One');
  app.platform.fs.failNext('writeAtomic', kind, os);
  await advance(app.platform, 1_000);
  expect(app.writes).toHaveBeenCalledTimes(1);
  expect(app.platform.fs.textOf(A)).toBe(late); // nothing changed on disk
  const notice = noticeTexts(app.ctx).join('\n');
  expect(notice).toContain(A);
  expect(notice).toContain(os);
  expect(await logText(app.platform)).toContain(`save_failed path="${A}" error="${os}"`);
  expect(editor().view.editable).toBe(true);
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(A);
  await typeText(' Two'); // editing continues
  app.platform.fs.failNext('writeAtomic', kind, os); // still failing at the first retry
  await advance(app.platform, 9_999);
  expect(app.writes).toHaveBeenCalledTimes(2); // the debounce after ' Two' tried once more
  await advance(app.platform, 10_000);
  expect(app.writes.mock.calls.length).toBeGreaterThanOrEqual(3);
  expect(app.platform.fs.textOf(A)).toContain(' One Two');
  expect(noticeTexts(app.ctx).join('\n')).not.toContain(os); // the notice goes once the save succeeds
}

test('US-071-AC3: a failed save keeps the document open and editable, shows the OS error and path, and retries every 10 seconds until it succeeds', async () => {
  const app = await openA();
  await typeText(' One');
  app.platform.fs.failNext('writeAtomic', 'disk_full', 'No space left on device (os error 28)');
  await advance(app.platform, 1_000);
  expect(app.platform.fs.textOf(A)).toBe(late);
  expect(noticeTexts(app.ctx).join('\n')).toMatch(/No space left on device \(os error 28\)/);
  expect(noticeTexts(app.ctx).join('\n')).toContain(A);
  expect(await logText(app.platform)).toContain(`save_failed path="${A}" error="No space left on device (os error 28)"`);
  expect(editor().view.editable).toBe(true);
  await advance(app.platform, 9_999);
  expect(app.writes).toHaveBeenCalledTimes(1);
  await advance(app.platform, 1);
  expect(app.writes).toHaveBeenCalledTimes(2); // the retry, timed by the clock driver
  expect(app.platform.fs.textOf(A)).toContain(' One');
  expect(noticeTexts(app.ctx)).toEqual([]);
});

test('US-071-AC3: a save that keeps failing keeps retrying every 10 seconds', async () => {
  const app = await openA();
  await failingSave(app, 'disk_full', 'No space left on device (os error 28)');
});

test('US-078-AC4: if the file becomes read-only, editing continues and the save-failure behaviour applies', async () => {
  const app = await openA();
  await failingSave(app, 'permission', 'Access is denied. (os error 5)');
});

test('US-078-AC1: if the open file is deleted or renamed outside, the document stays open and a notice gives the last known path', async () => {
  for (const how of ['delete', 'rename'] as const) {
    const app = await openA();
    await typeText(' Kept');
    await act(async () => {
      if (how === 'delete') app.platform.fs.outsideRemove(A);
      else {
        app.platform.fs.outsideRemove(A); // a rename: gone from this path
        app.platform.fs.putScript('/w/renamed.fountain', late);
      }
    });
    await settle();
    const notice = noticeTexts(app.ctx).join('\n');
    expect(notice).toContain(`Last known path: ${A}`);
    expect(await logText(app.platform)).toContain(`error area=watch error="missing ${A}"`);
    expect(editor().model().blocks.length).toBeGreaterThan(5);
    expect(editor().view.dom.textContent).toContain(' Kept');
    await typeText(' More');
    await advance(app.platform, 30_000);
    expect(app.platform.fs.textOf(A)).toBeUndefined(); // the app does not recreate the file on its own
    expect(app.ctx.lifecycle.currentScriptPath()).toBe(A);
    cleanup();
  }
});

test('US-078-AC2: Save a copy as writes the current document to a new location and continues from there', async () => {
  const app = await openA();
  await typeText(' Copied');
  await act(async () => app.platform.fs.outsideRemove(A));
  await settle();
  app.platform.dialog.answers.push('/elsewhere/late-shift.fountain');
  const ask = vi.spyOn(app.platform.dialog, 'saveScript');
  const copy = commands().find((c) => c.id === 'file.save-copy')!;
  expect(copy).toMatchObject({ label: 'Save a copy as…', menu: 'file' });
  await act(async () => void (await copy.run(app.ctx)));
  await settle();
  expect(ask).toHaveBeenCalledWith('late-shift.fountain');
  const text = app.platform.fs.textOf('/elsewhere/late-shift.fountain')!;
  expect(text).toContain(' Copied');
  expect(text.replace(' Copied', '')).toBe(late);
  expect(app.ctx.lifecycle.currentScriptPath()).toBe('/elsewhere/late-shift.fountain');
  expect(noticeTexts(app.ctx).join('\n')).not.toContain('Last known path');
  await typeText(' Next');
  await advance(app.platform, 1_000);
  expect(app.platform.fs.textOf('/elsewhere/late-shift.fountain')).toContain(' Copied Next');
  expect(app.platform.fs.textOf(A)).toBeUndefined();
});

test('US-078-AC2: a failed Save a copy as shows the folder and OS error, logs it, and keeps the script where it was', async () => {
  const app = await openA();
  app.platform.dialog.answers.push('/locked/late-shift.fountain');
  app.platform.fs.failNext('writeAtomic', 'permission', 'Permission denied (os error 13)');
  await act(async () => void (await commands().find((c) => c.id === 'file.save-copy')!.run(app.ctx)));
  await settle();
  expect(noticeTexts(app.ctx).join('\n')).toContain('/locked');
  expect(noticeTexts(app.ctx).join('\n')).toContain('Permission denied (os error 13)');
  expect(await logText(app.platform)).toContain('save_failed path="/locked/late-shift.fountain" error="Permission denied (os error 13)"');
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(A);
  expect(app.platform.fs.textOf(A)).toBe(late);
});

test('US-078-AC3: if the file reappears at the same path with different content, it is treated as an outside change', async () => {
  const app = await openA();
  await typeText(' Ours');
  await advance(app.platform, 1_000); // saved
  const saved = app.platform.fs.textOf(A)!;
  await act(async () => app.platform.fs.outsideRemove(A));
  await settle();
  const theirs = saved.replace('Copyright: 2026 Test Author', 'Copyright: 2026 Someone Else');
  expect(theirs).not.toBe(saved);
  await act(async () => app.platform.fs.outsideWrite(A, theirs));
  await settle();
  expect(editor().model().titlePage.find((f) => f.key === 'Copyright')!.value).toBe('2026 Someone Else');
  expect(editor().view.dom.textContent).toContain(' Ours');
  expect(await logText(app.platform)).toContain(`outside_change_applied path="${A}"`);
  expect(noticeTexts(app.ctx).join('\n')).not.toContain('Last known path');
  await typeText(' Again');
  await advance(app.platform, 1_000);
  expect(app.platform.fs.textOf(A)).toContain('Someone Else');
  expect(app.platform.fs.textOf(A)).toContain(' Ours Again');
});

test('US-078-AC3: a reappeared file whose content conflicts with ours is not saved over; ours stays open', async () => {
  const app = await openA();
  await act(async () => app.platform.fs.outsideRemove(A));
  await settle();
  await typeText(' Ours');
  const theirs = late.replace('Copyright: 2026 Test Author', 'Copyright: theirs');
  const line = editorLines().find(([, t]) => t.endsWith(' Ours'))![1].replace(' Ours', '');
  const clash = theirs.replace(line, line + ' Theirs');
  await act(async () => app.platform.fs.outsideWrite(A, clash));
  await settle();
  expect(await logText(app.platform)).toMatch(new RegExp(`merge_conflict path="${A}" count=1`));
  expect(noticeTexts(app.ctx).join('\n')).toContain('Save a copy as');
  await advance(app.platform, 30_000);
  expect(app.platform.fs.textOf(A)).toBe(clash); // nothing changed on disk
  expect(editor().view.dom.textContent).toContain(' Ours');
});

test('US-007-AC2: after a forced termination, reopening shows every change made more than 2 seconds before it', async () => {
  const app = await openA();
  await typeText(' Before');
  await advance(app.platform, 2_001);
  await typeText(' Late'); // less than 2 s before the end: may be lost
  const onDisk = app.platform.fs.textOf(A)!; // terminated now: no quit sequence, no further timers
  cleanup();
  const next = await launch({ before: (p) => p.fs.putScript(A, onDisk) });
  await act(async () => next.platform.window.drop(A));
  await settle();
  expect(editor().view.dom.textContent).toContain(' Before');
});
