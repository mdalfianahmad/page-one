// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { act, cleanup, fireEvent } from '@testing-library/react';
import { commands } from '../../../src/app/registries';
import { fixtureText } from '../../support/fixtures';
import { advance, editor, editorLines, launch, noticeTexts, placeAtEnd, settle, typeText } from './support';

afterEach(cleanup);

const A = '/w/late-shift.fountain';

async function openA() {
  const app = await launch({ before: (p) => p.fs.putScript(A, fixtureText('late-shift.fountain')) });
  await act(async () => app.platform.window.drop(A));
  await settle();
  placeAtEnd(editorLines().findIndex(([type]) => type === 'action'));
  const at: number[] = [];
  app.writes.mockImplementation(async function (this: unknown, path: string, text: string) {
    at.push(app.platform.clock.wallNow());
    app.platform.fs.putScript(path, text);
  });
  return { ...app, at };
}

test('US-070-AC1: a change is written to the file within 1 second of the last keystroke', async () => {
  const app = await openA();
  await typeText('A');
  await advance(app.platform, 500);
  await typeText('B');
  await advance(app.platform, 999);
  expect(app.writes).not.toHaveBeenCalled();
  await advance(app.platform, 1);
  expect(app.writes).toHaveBeenCalledTimes(1);
  expect(app.platform.fs.textOf(A)).toContain('AB');
  expect(app.at).toEqual([1500]);
});

test('US-070-AC2: during continuous typing a save still happens at least every 5 seconds of unsaved typing', async () => {
  const app = await openA();
  const typed: number[] = [];
  for (let t = 0; t < 12_000; t += 400) {
    typed.push(app.platform.clock.wallNow());
    await typeText('x');
    await advance(app.platform, 400);
  }
  expect(app.at.length).toBeGreaterThanOrEqual(2);
  // Typing never stopped for the 1 s debounce, yet every keystroke before the last 5 s is on disk within 5 s.
  for (const k of typed.filter((k) => k <= 12_000 - 5_000)) {
    expect(app.at.find((w) => w >= k)! - k).toBeLessThanOrEqual(5_000);
  }
  expect(app.at[0]).toBe(5_000);
});

test('US-070-AC3: Ctrl/Cmd+S saves immediately and shows nothing', async () => {
  const app = await openA();
  await typeText('A');
  let ev!: boolean;
  await act(async () => void (ev = fireEvent.keyDown(editor().view.dom, { key: 's', ctrlKey: true })));
  await settle();
  expect(ev).toBe(false); // default prevented: the webview's own save does not run
  expect(app.writes).toHaveBeenCalledTimes(1);
  expect(app.at).toEqual([0]);
  await typeText('B');
  await act(async () => void fireEvent.keyDown(editor().view.dom, { key: 's', metaKey: true }));
  await settle();
  expect(app.writes).toHaveBeenCalledTimes(2);
  expect(app.platform.fs.textOf(A)).toContain('AB');
  expect(noticeTexts(app.ctx)).toEqual([]);
  const save = commands().find((c) => c.shortcut === 'Mod+S');
  expect(save).toMatchObject({ menu: 'file' });
  await typeText('C');
  await act(async () => void (await save!.run(app.ctx)));
  expect(app.writes).toHaveBeenCalledTimes(3);
});

test('US-070-AC4: closing completes the pending save first, with no "unsaved changes" prompt', async () => {
  const app = await openA();
  await typeText('Last words');
  await act(async () => app.platform.window.requestClose());
  await settle();
  expect(app.platform.fs.textOf(A)).toContain('Last words');
  expect(app.platform.window.closed).toBe(true);
  expect(app.writes.mock.invocationCallOrder[0]).toBeDefined();
  expect(noticeTexts(app.ctx)).toEqual([]);
  expect(document.querySelector('dialog, [role="dialog"], [role="alertdialog"], [aria-modal]')).toBeNull();
});
