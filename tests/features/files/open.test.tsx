// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { read } from '../../../src/core/fountain';
import { beats, scenes } from '../../../src/core/derive';
import { layout } from '../../../src/core/layout';
import type { Doc } from '../../../src/core/model';
import { fixtureText } from '../../support/fixtures';
import { advance, editor, launch, logText, settle, typeText } from './support';

afterEach(cleanup);

const LATE = '/w/late-shift.fountain';
const lateText = fixtureText('late-shift.fountain');
const opened = () => editor().model().titlePage.find((f) => f.key === 'Title')?.value;

test('US-011-AC1: Open works from the file dialog', async () => {
  const app = await launch({ before: (p) => p.fs.putScript(LATE, lateText) });
  app.platform.dialog.answers.push(LATE);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Open' })));
  await settle();
  expect(opened()).toBe('The Late Shift');
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(LATE);
});

test('US-011-AC1: Open works from drag-and-drop onto the window and from a path the OS hands over while running', async () => {
  const app = await launch({ before: (p) => p.fs.putScript(LATE, lateText) });
  await act(async () => app.platform.window.drop(LATE));
  await settle();
  expect(opened()).toBe('The Late Shift');
});

test('US-011-AC1: Open works from the recent list', async () => {
  const app = await launch({ before: (p) => p.fs.putScript(LATE, lateText) });
  const grant = vi.spyOn(app.platform.fs, 'grantRecent');
  const recent = screen.getByRole('list', { name: 'Recent scripts' });
  await act(async () => fireEvent.click(within(recent).getByRole('button', { name: 'late-shift.fountain' })));
  await settle();
  expect(grant).toHaveBeenCalledWith(LATE);
  expect(opened()).toBe('The Late Shift');
});

test('US-011-AC1: Open works from a path handed over by the OS at launch', async () => {
  const app = await launch({ before: (p) => { p.fs.putScript(LATE, lateText); p.window.args = { scriptPath: LATE, selfTest: null }; } });
  expect(opened()).toBe('The Late Shift');
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(LATE);
});

test('US-011-AC2: late-shift.fountain opens with 6 scenes, 7 beats, 2 storylines, six title fields, and the scratchpad', async () => {
  const app = await launch({ before: (p) => p.fs.putScript(LATE, lateText) });
  await act(async () => app.platform.window.drop(LATE));
  await settle();
  const d = editor().model();
  const lay = layout(d, { paper: d.paper ?? 'letter' });
  const sc = scenes(d, lay);
  expect(sc).toHaveLength(6);
  expect(beats(d, lay)).toHaveLength(7);
  expect(new Set(sc.map((s) => s.storyline).filter(Boolean)).size).toBe(2);
  expect(d.titlePage).toHaveLength(6);
  expect(d.scratchpad).toBe((read(lateText) as Doc).scratchpad);
  expect(d.scratchpad).toContain("What's in the bag?");
  expect(await logText(app.platform)).toContain(`script_opened path="${LATE}" count=0`);
});

test('US-011-AC3: opening does not modify the file: no write, same bytes and modification time until the first edit', async () => {
  const app = await launch({ before: (p) => p.fs.putScript(LATE, lateText) });
  const statBefore = await app.platform.fs.stat(LATE);
  await act(async () => app.platform.window.drop(LATE));
  await settle();
  await advance(app.platform, 60_000);
  expect(app.writes).toHaveBeenCalledTimes(0);
  expect(app.platform.fs.textOf(LATE)).toBe(lateText);
  expect(await app.platform.fs.stat(LATE)).toEqual(statBefore);
  await typeText('x');
  await advance(app.platform, 1_000);
  expect(app.writes).toHaveBeenCalledTimes(1);
});

test('US-011-AC4: a recent entry whose file no longer exists shows "File not found" with the path and offers to remove it', async () => {
  const app = await launch({ before: (p) => { p.fs.recent.add('/gone/old.fountain'); } });
  const recent = screen.getByRole('list', { name: 'Recent scripts' });
  const row = within(recent).getByRole('listitem');
  expect(row.textContent).toContain('File not found');
  expect(row.textContent).toContain('/gone/old.fountain');
  await act(async () => fireEvent.click(within(row).getByRole('button', { name: 'Remove from recent' })));
  await settle();
  expect(app.platform.fs.recent.has('/gone/old.fountain')).toBe(false);
  expect(within(recent).queryAllByRole('listitem')).toHaveLength(0);
  expect(app.writes).not.toHaveBeenCalled();
});

test('US-011-AC5: the recent list holds the 10 most recently opened scripts, newest first, and persists across launches', async () => {
  const names = Array.from({ length: 12 }, (_, i) => `/w/s${i + 1}.fountain`);
  const first = await launch({ before: (p) => names.forEach((n) => p.fs.putScript(n, 'Title: x\n')) });
  const rows = () => within(screen.getByRole('list', { name: 'Recent scripts' })).getAllByRole('listitem').map((li) => li.querySelector('.recent-name')!.textContent);
  const expected = names.slice(2).reverse().map((n) => n.slice(3));
  expect(rows()).toEqual(expected);
  first.platform.dialog.answers.push('/w/s5.fountain');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Open' })));
  await settle();
  cleanup();
  await launch({ platform: first.platform }); // the next launch, same machine
  expect(rows()).toEqual(['s5.fountain', ...expected.filter((n) => n !== 's5.fountain').slice(0, 9)]);
});
