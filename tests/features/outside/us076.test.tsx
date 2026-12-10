// @vitest-environment jsdom
// US-076: snapshots.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { commands } from '../../../src/app/registries';
import { SNAPSHOT_INTERVAL_MS } from '../../../src/core/constants';
import { A, LATE, advance, editorLines, lineOf, noticeTexts, openScript, outsideWrite, placeAtEnd, typeText, withScene } from './support';

afterEach(cleanup);

const S1 = 'He drops the bag. It clinks.';
const seqs = async (app: Awaited<ReturnType<typeof openScript>>, path = A) => (await app.platform.fs.snapshots.list(path)).map((e) => e.seq);
const snapTexts = (app: Awaited<ReturnType<typeof openScript>>) => app.calls.filter((c) => c.op === 'snapshot').map((c) => c.text);

/** Types at the end of the scene-1 line and lets the save land. */
async function editAndSave(app: Awaited<ReturnType<typeof openScript>>, text: string) {
  placeAtEnd(lineOf(editorLines().find(([, t]) => t.startsWith(S1))![1]));
  await typeText(text);
  await advance(app.platform, 1000);
}

test('US-076-AC1: before an outside change is applied, the previous version is stored as a snapshot', async () => {
  const app = await openScript();
  await outsideWrite(app, withScene(LATE));
  const snap = app.calls.find((c) => c.op === 'snapshot')!;
  expect(snap.text).toBe(LATE);
  // The call log: the snapshot was written while the editor still showed the previous version.
  expect(snap.editorText).not.toContain('INT. ROOF - DAWN');
  expect(lineOf('INT. ROOF - DAWN')).toBeGreaterThan(0);
  expect(await seqs(app)).toEqual([1]);
});

test('US-076-AC1: if the snapshot cannot be written, the outside change is not applied and the writer is told', async () => {
  const app = await openScript();
  const before = editorLines();
  app.platform.fs.failNext('snapshots.write', 'disk_full', 'No space left on device');
  await outsideWrite(app, withScene(LATE));
  expect(editorLines()).toEqual(before);
  expect(await seqs(app)).toEqual([]);
  expect(noticeTexts(app.ctx).join('\n')).toContain('No space left on device');
});

test('US-076-AC2: a snapshot is stored after every 10 minutes in which at least one edit was made', async () => {
  const app = await openScript();
  await editAndSave(app, ' One.'); // first save of the run: no snapshot yet, so one is due
  expect(await seqs(app)).toEqual([1]);
  await advance(app.platform, 2 * 60_000);
  await editAndSave(app, ' Two.');
  expect(await seqs(app)).toEqual([1]); // only 2 minutes since the last snapshot
  await advance(app.platform, 20 * 60_000); // 20 minutes with no edit: no save, no snapshot
  expect(await seqs(app)).toEqual([1]);
  await editAndSave(app, ' Three.');
  expect(await seqs(app)).toEqual([1, 2]);
  expect(snapTexts(app)[1]).toContain(`${S1} One. Two. Three.`);
});

test('US-076-AC3: the 30 most recent snapshots are kept; older ones are removed', async () => {
  const app = await openScript();
  for (let seq = 1; seq <= 30; seq++) await app.platform.fs.snapshots.write(A, seq, `old ${seq}`);
  await outsideWrite(app, withScene(LATE));
  const kept = await seqs(app);
  expect(kept.length).toBe(30);
  expect(kept[0]).toBe(2);
  expect(kept[29]).toBe(31);
});

test('US-076-AC4: "Open snapshots folder" opens the folder for the current script', async () => {
  const app = await openScript();
  const cmd = commands().find((c) => c.label === 'Open snapshots folder')!;
  expect(cmd.enabled?.(app.ctx) ?? true).toBe(true);
  await act(async () => void (await cmd.run(app.ctx)));
  expect(app.platform.shell.calls).toEqual([{ op: 'openFolder', target: { area: 'snapshots', scriptPath: A } }]);
});

test('US-076-AC5: snapshot names contain the script name and a sequence number, and sort in order of creation', async () => {
  const app = await openScript();
  for (let seq = 1; seq <= 8; seq++) await app.platform.fs.snapshots.write(A, seq, `old ${seq}`);
  await outsideWrite(app, withScene(LATE));
  await outsideWrite(app, withScene(LATE).replace(S1, `${S1} Again.`));
  const entries = await app.platform.fs.snapshots.list(A);
  expect(entries.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const names = entries.map((e) => e.name);
  expect(names.every((n) => n.includes('late-shift') && /\d+/.test(n))).toBe(true);
  expect([...names].sort()).toEqual(names); // 9 before 10
  expect(snapTexts(app).slice(8)).toEqual([LATE, withScene(LATE)]);
});

test('US-076-AC6: the interval is measured with the wall clock at save time; a clock that moved backwards counts as due', async () => {
  const app = await openScript();
  app.platform.clock.setWall(1_000_000_000);
  await editAndSave(app, ' One.');
  expect(await seqs(app)).toEqual([1]);
  // The wall clock decides, not the timer clock: 9 minutes 59 seconds of wall time is not enough.
  app.platform.clock.setWall(1_000_000_000 + SNAPSHOT_INTERVAL_MS - 1000); // saved 1 s later: 9:59 after the first
  await editAndSave(app, ' Two.');
  expect(await seqs(app)).toEqual([1]);
  app.platform.clock.setWall(1_000_000_000 + SNAPSHOT_INTERVAL_MS); // saved exactly 10:00 after the first
  await editAndSave(app, ' Three.');
  expect(await seqs(app)).toEqual([1, 2]);
  app.platform.clock.setWall(500_000_000); // moved backwards
  await editAndSave(app, ' Four.');
  expect(await seqs(app)).toEqual([1, 2, 3]);
});

test('US-076-AC7: each script\'s snapshots are kept by its full path, so two scripts with the same name do not share them', async () => {
  const B = '/other/late-shift.fountain';
  const app = await openScript();
  await outsideWrite(app, withScene(LATE));
  app.platform.fs.putScript(B, LATE);
  await act(async () => app.platform.window.drop(B));
  await advance(app.platform, 0);
  await outsideWrite(app, LATE.replace(S1, `${S1} B.`), B);
  const paths = app.calls.filter((c) => c.op === 'snapshot').map((c) => c.path);
  expect(paths).toEqual([A, B]);
  expect(await seqs(app, A)).toEqual([1]);
  expect(await seqs(app, B)).toEqual([1]);
});
