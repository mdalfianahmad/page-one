// @vitest-environment jsdom
// US-074: the writer edits while an outside tool changes the file.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { A, LATE, advance, editor, editorLines, lineOf, logText, noticeTexts, openScript, outsideWrite, placeAtEnd, typeText } from './support';

afterEach(cleanup);

const S1 = 'He drops the bag. It clinks.'; // scene 1
const S5 = 'Maya writes on the bonnet of a car that is not hers. Dev keeps watch over the bag.'; // scene 5
const RECOVERY = '/w/late-shift.recovered-1.fountain';
const noModal = () => document.querySelector('dialog, [aria-modal="true"], [role="dialog"], [role="alertdialog"]');

test('US-074-AC1: an unsaved edit in scene 1 and an outside change to scene 5 both end up in the document and the file', async () => {
  const app = await openScript();
  placeAtEnd(lineOf(S1));
  await typeText(' Ours.');
  expect(app.platform.fs.textOf(A)).toBe(LATE); // unsaved
  await outsideWrite(app, LATE.replace(S5, `${S5} Theirs.`));
  expect(lineOf(`${S1} Ours.`)).toBeGreaterThan(0);
  expect(lineOf(`${S5} Theirs.`)).toBeGreaterThan(0);
  await advance(app.platform, 1000);
  const file = app.platform.fs.textOf(A)!;
  expect(file).toContain(`${S1} Ours.`);
  expect(file).toContain(`${S5} Theirs.`);
  expect(app.platform.fs.textOf(RECOVERY)).toBeUndefined();
  expect(noticeTexts(app.ctx)).toEqual([]);
});

test('US-074-AC2: a paragraph both sides changed shows the outside version; the writer\'s version is saved to the recovery file first', async () => {
  const app = await openScript();
  placeAtEnd(lineOf(S1));
  await typeText(' Ours.');
  await outsideWrite(app, LATE.replace(S1, `${S1} Theirs.`));
  expect(lineOf(`${S1} Theirs.`)).toBeGreaterThan(0);
  expect(lineOf(`${S1} Ours.`)).toBe(-1);
  const recovered = app.platform.fs.textOf(RECOVERY);
  expect(recovered).toContain(`${S1} Ours.`);
  // The recovery file was written while the editor still showed the writer's version.
  const sibling = app.calls.find((c) => c.op === 'writeSibling')!;
  expect(sibling.path).toBe('late-shift.recovered-1.fountain');
  expect(sibling.editorText).toContain(`${S1} Ours.`);
  expect(sibling.editorText).not.toContain('Theirs.');
  expect(await logText(app.platform)).toMatch(/merge_conflict path="\/w\/late-shift.fountain" count=1/);
  await advance(app.platform, 1000);
  expect(app.platform.fs.textOf(A)).toBe(LATE.replace(S1, `${S1} Theirs.`));
});

test('US-074-AC2: a second conflict uses the next free recovery number', async () => {
  const app = await openScript();
  for (const n of [1, 2]) {
    placeAtEnd(lineOf(editorLines().find(([, t]) => t.startsWith(S1))![1]));
    await typeText(` Ours ${n}.`);
    await outsideWrite(app, LATE.replace(S1, `${S1} Theirs ${n}.`));
  }
  expect(app.platform.fs.textOf('/w/late-shift.recovered-1.fountain')).toContain('Ours 1.');
  expect(app.platform.fs.textOf('/w/late-shift.recovered-2.fountain')).toContain('Ours 2.');
});

test('US-074-AC2: if the recovery file cannot be written, the document is not changed', async () => {
  const app = await openScript();
  placeAtEnd(lineOf(S1));
  await typeText(' Ours.');
  const before = editorLines();
  app.platform.fs.failNext('writeSibling', 'disk_full', 'No space left on device');
  await outsideWrite(app, LATE.replace(S1, `${S1} Theirs.`));
  expect(editorLines()).toEqual(before);
  expect(app.platform.fs.textOf(RECOVERY)).toBeUndefined();
  expect(noticeTexts(app.ctx).join('\n')).toContain('No space left on device');
  expect(await logText(app.platform)).not.toContain('outside_change_applied');
});

test('US-074-AC3: a notice names the recovery file, does not take focus, and typing carries on', async () => {
  const app = await openScript();
  placeAtEnd(lineOf(S1));
  await typeText(' Ours.');
  editor().view.focus();
  expect(document.activeElement).toBe(editor().view.dom);
  await outsideWrite(app, LATE.replace(S1, `${S1} Theirs.`));
  expect(noticeTexts(app.ctx).join('\n')).toContain('late-shift.recovered-1.fountain');
  expect(document.body.textContent).toContain('late-shift.recovered-1.fountain');
  expect(document.activeElement).toBe(editor().view.dom);
  await typeText(' Still typing');
  expect(editor().view.dom.textContent).toContain(' Still typing');
});

test('US-074-AC4: no modal dialog appears, with or without a conflict', async () => {
  const app = await openScript();
  placeAtEnd(lineOf(S1));
  await typeText(' Ours.');
  await outsideWrite(app, LATE.replace(S5, `${S5} Theirs.`));
  expect(noModal()).toBeNull();
  await act(async () => undefined);
  await outsideWrite(app, LATE.replace(S1, `${S1} Theirs.`));
  expect(app.platform.fs.textOf(RECOVERY)).toBeDefined();
  expect(noModal()).toBeNull();
});
