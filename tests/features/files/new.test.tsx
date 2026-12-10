// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { read } from '../../../src/core/fountain';
import { emptyBeatCount } from '../../../src/core/derive';
import type { Doc } from '../../../src/core/model';
import { advance, editor, launch, logText, noticeTexts, settle } from './support';

afterEach(cleanup);

async function createScript(path: string | null, source: 'Free' | 'Story Spine' = 'Free') {
  const app = await launch();
  app.platform.dialog.answers.push(path);
  const ask = vi.spyOn(app.platform.dialog, 'saveScript');
  fireEvent.click(screen.getByRole('button', { name: 'New script' }));
  expect(screen.getAllByRole('radio').map((r) => r.parentElement!.textContent!.trim())).toEqual(['Free', 'Story Spine']);
  fireEvent.click(screen.getByRole('radio', { name: source }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Choose name and folder' })));
  await settle();
  return { ...app, ask };
}

const cursorBlock = () => editor().view.state.selection.$head.parent;

test('US-010-AC1: New script asks for a beat source, then a file name and folder, then creates the .fountain file', async () => {
  const { platform, ask } = await createScript('/w/My Film.fountain', 'Story Spine');
  expect(ask).toHaveBeenCalledTimes(1);
  expect(ask.mock.calls[0]![0]).toMatch(/\.fountain$/);
  expect(platform.fs.textOf('/w/My Film.fountain')).toMatch(/^Title: My Film\n/);
});

test('US-010-AC1: cancelling the system dialog creates nothing and stays on the start screen', async () => {
  const { platform, writes } = await createScript(null);
  expect(writes).not.toHaveBeenCalled();
  expect(platform.fs.recent.size).toBe(0);
  expect(screen.getByRole('region', { name: 'Start' })).toBeTruthy();
});

test('US-010-AC2: with Free the file is exactly one Title line and no beats; the empty Scene Heading exists only in the editor', async () => {
  const { platform, writes } = await createScript('/w/My Film.fountain', 'Free');
  expect(platform.fs.textOf('/w/My Film.fountain')).toBe('Title: My Film\n');
  const d = read('Title: My Film\n') as Doc;
  expect(d.blocks).toEqual([]);
  const v = editor().view;
  expect(v.state.doc.childCount).toBe(1);
  expect(v.state.doc.child(0).attrs.type).toBe('scene_heading');
  expect(v.state.doc.child(0).textContent).toBe('');
  expect(editor().model().blocks).toEqual([]);
  await advance(platform, 10_000);
  expect(writes).toHaveBeenCalledTimes(1);
  expect(platform.fs.textOf('/w/My Film.fountain')).toBe('Title: My Film\n');
});

test('US-010-AC3: with Story Spine the file holds the Title line and the seven beats in order, and 7 of 7 beats have no scenes yet', async () => {
  const { platform } = await createScript('/w/My Film.fountain', 'Story Spine');
  const text = platform.fs.textOf('/w/My Film.fountain')!;
  expect(text.split('\n')[0]).toBe('Title: My Film');
  const d = read(text) as Doc;
  expect(d.blocks.map((b) => (b.kind === 'beat' ? [b.title, b.description, b.done] : b.kind))).toEqual([
    ['Once upon a time', '', false],
    ['Every day', '', false],
    ['Until one day', '', false],
    ['Because of that', '', false],
    ['Because of that', '', false],
    ['Until finally', '', false],
    ['And ever since then', '', false],
  ]);
  expect(text).toContain('## Once upon a time');
  expect(emptyBeatCount(d).label).toBe('7 of 7 beats have no scenes yet');
});

test('US-010-AC4: the Script view opens with the cursor in an empty Scene Heading (Free and Story Spine)', async () => {
  for (const source of ['Free', 'Story Spine'] as const) {
    await createScript(`/w/${source}.fountain`, source);
    expect(screen.queryByRole('region', { name: 'Start' })).toBeNull();
    expect(cursorBlock().attrs.type).toBe('scene_heading');
    expect(cursorBlock().textContent).toBe('');
    expect(document.activeElement).toBe(editor().view.dom);
    cleanup();
  }
});

test('US-010-AC5: an existing file name brings no prompt of the app own; the file is replaced', async () => {
  const { platform, ctx } = await createScript('/w/Old.fountain', 'Free');
  expect(platform.fs.textOf('/w/Old.fountain')).toBe('Title: Old\n');
  expect(noticeTexts(ctx)).toEqual([]);
  expect(document.querySelector('dialog, [role="dialog"], [aria-modal]')).toBeNull();
});

test('US-010-AC6: an unwritable folder gives a message naming the folder and the OS error, logs it, and opens no script', async () => {
  const app = await launch();
  app.platform.dialog.answers.push('/locked/My Film.fountain');
  app.platform.fs.failNext('writeAtomic', 'permission', 'Permission denied (os error 13)');
  fireEvent.click(screen.getByRole('button', { name: 'New script' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Choose name and folder' })));
  await settle();
  const before = app.platform.fs.textOf('/locked/My Film.fountain');
  const text = noticeTexts(app.ctx).join('\n');
  expect(text).toContain('/locked');
  expect(text).toContain('Permission denied (os error 13)');
  expect(await logText(app.platform)).toMatch(/save_failed path="\/locked\/My Film.fountain" error="Permission denied \(os error 13\)"/);
  expect(screen.getByRole('region', { name: 'Start' })).toBeTruthy();
  expect(document.querySelector('.script-editor')).toBeNull();
  expect(app.ctx.lifecycle.currentScriptPath()).toBeNull();
  await advance(app.platform, 20_000); // no retry for a script that never opened
  expect(app.writes).toHaveBeenCalledTimes(1);
  expect(app.platform.fs.textOf('/locked/My Film.fountain')).toBe(before);
});
