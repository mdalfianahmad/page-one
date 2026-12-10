// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { fixtureText } from '../../support/fixtures';
import { editor, editorLines, launch, placeAtEnd, noticeTexts, settle, typeText } from './support';

afterEach(cleanup);

const A = '/w/late-shift.fountain';
const B = '/w/messy-ai.fountain';

async function openA() {
  const app = await launch({ before: (p) => { p.fs.putScript(A, fixtureText('late-shift.fountain')); p.fs.putScript(B, fixtureText('messy-ai.fountain')); } });
  await act(async () => app.platform.window.drop(A));
  await settle();
  placeAtEnd(editorLines().findIndex(([type]) => type === 'action'));
  return { ...app, reads: vi.spyOn(app.platform.fs, 'read') };
}

test('US-013-AC1: opening a second script first completes the pending save of the first, then replaces it', async () => {
  const app = await openA();
  await typeText('Zed ');
  expect(app.writes).not.toHaveBeenCalled(); // still pending: the debounce has not run
  await act(async () => app.platform.window.drop(B));
  await settle();
  expect(app.platform.fs.textOf(A)).toContain('Zed ');
  expect(app.writes).toHaveBeenCalledTimes(1);
  expect(app.writes.mock.calls[0]![0]).toBe(A);
  const readB = app.reads.mock.calls.findIndex((c) => c[0] === B);
  expect(app.writes.mock.invocationCallOrder[0]!).toBeLessThan(app.reads.mock.invocationCallOrder[readB]!);
  expect(editor().model().titlePage[0]).toEqual({ key: 'Title', value: 'Messy AI Draft' });
  expect(app.ctx.lifecycle.currentScriptPath()).toBe(B);
  // Typing now goes to B only.
  await typeText('Q');
  await act(async () => app.platform.clock.advance(1_000));
  await settle();
  expect(app.writes.mock.calls.map((c) => c[0])).toEqual([A, B]);
  expect(app.platform.fs.textOf(A)).not.toContain('Q');
});

test('US-013-AC2: switching scripts shows no "save changes?" prompt', async () => {
  const app = await openA();
  await typeText('Zed ');
  await act(async () => app.platform.window.drop(B));
  await settle();
  expect(noticeTexts(app.ctx)).toEqual([]);
  expect(document.querySelector('dialog, [role="dialog"], [role="alertdialog"], [aria-modal]')).toBeNull();
  expect(document.body.textContent).not.toMatch(/save changes/i);
});

test('US-013-AC3: opening the script that is already open does nothing else', async () => {
  const app = await openA();
  await typeText('Zed ');
  const stateBefore = editor().view.state;
  await act(async () => app.platform.window.drop(A));
  await settle();
  expect(app.reads).not.toHaveBeenCalled();
  expect(editor().view.state).toBe(stateBefore);
  expect(app.writes).not.toHaveBeenCalled();
  expect(noticeTexts(app.ctx)).toEqual([]);
});

test('Keeps the open script when the Script view is shown again from the view switcher (non-negotiable: never lose the document)', async () => {
  const app = await openA();
  await typeText('Zed ');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Outline' })));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Script' })));
  await settle();
  await act(async () => fireEvent.focusIn(editor().view.dom)); // the writer clicks into the page
  expect(editor().view.dom.textContent).toContain('Zed ');
  placeAtEnd(editorLines().findIndex(([type]) => type === 'action'));
  await typeText('Q');
  await act(async () => app.platform.clock.advance(1_000));
  await settle();
  expect(app.platform.fs.textOf(A)).toContain('Q');
  expect(app.platform.fs.textOf(A)).toContain('Zed ');
});
