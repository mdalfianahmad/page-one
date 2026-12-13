// @vitest-environment jsdom
// US-110 save_script and US-111 new_script: the writer's Save now and File > New script…, reused as they are.
import { act } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { suggestionsFor } from '../../../src/features/assistant';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform } from '../../../src/platform/fake';
import { launch } from '../files/support';
import { call, code, editor, ok, openLate, settle, state } from './support';

type App = Awaited<ReturnType<typeof openLate>>;
const DIRECT = 'assistant.writeWithoutAsking';

async function type(text: string) {
  await act(async () => {
    const v = editor().view;
    v.dispatch(v.state.tr.insertText(text, 1));
  });
}

/** Holds the system dialog open until `choose` answers it (through the fake's own answer, so the path is granted). */
function holdDialog(app: { platform: App['platform'] }) {
  const real = app.platform.dialog.saveScript.bind(app.platform.dialog);
  let resolve: (p: string | null) => void = () => undefined;
  const ask = vi.spyOn(app.platform.dialog, 'saveScript').mockImplementation(() => new Promise((r) => (resolve = r)));
  const choose = async (path: string | null) => {
    app.platform.dialog.answers.push(path);
    const p = await real('Untitled.fountain');
    await act(async () => resolve(p));
    await settle();
  };
  return { ask, choose };
}

/** The dialog answers at once with `path`. */
function answerDialog(app: { platform: App['platform'] }, path: string | null) {
  app.platform.dialog.answers.push(path);
  return vi.spyOn(app.platform.dialog, 'saveScript');
}

async function noScript() {
  const platform = createFakePlatform();
  await platform.fs.appData.write('settings', 'settings.json', JSON.stringify({ 'assistant.enabled': true }));
  const app = await launch({ platform });
  return { ...app, path: '' };
}

describe('US-110 save_script', () => {
  test('US-110-AC1: save_script completes the pending save at once, as Save now does, with the setting off or on', async () => {
    for (const on of [false, true]) {
      const app = await openLate();
      await act(async () => app.ctx.settings.set(DIRECT, on));
      await type('Zed ');
      expect(app.platform.fs.textOf(app.path)).not.toContain('Zed ');
      const writes = app.writes.mock.calls.length;
      expect(await ok(app, 'save_script')).toEqual({ status: 'saved' });
      // No clock advance: written now, and the file is the document as it is.
      expect(app.writes.mock.calls.length).toBe(writes + 1);
      expect(app.platform.fs.textOf(app.path)).toBe(state(app).doc);
      // Nothing unsaved: saving again writes nothing.
      expect(await ok(app, 'save_script')).toEqual({ status: 'saved' });
      expect(app.writes.mock.calls.length).toBe(writes + 1);
    }
  });

  test('US-110-AC2: with no script open it is no_script; read-only is read_only; nothing is written', async () => {
    const none = await noScript();
    expect(code(await call(none, 'save_script'))).toBe('no_script');
    expect(none.writes).not.toHaveBeenCalled();
    const ro = await openLate({ text: new Uint8Array([...new TextEncoder().encode('INT. ROOM - DAY\n\n'), 0xff, 0x0a]) });
    expect(code(await call(ro, 'save_script'))).toBe('read_only');
    expect(ro.writes).not.toHaveBeenCalled();
  });

  test('US-110-AC3: a failed save is internal with no path in the message, and the usual save-failure notice shows', async () => {
    const app = await openLate({ path: '/Users/maya/Secret Folder/late-shift.fountain' });
    await type('Zed ');
    app.platform.fs.failNext('writeAtomic', 'permission', 'Permission denied');
    const out = await call(app, 'save_script');
    expect(code(out)).toBe('internal');
    const message = 'error' in out ? out.error.message : '';
    for (const part of ['Users', 'maya', 'Secret Folder', 'late-shift']) expect(message).not.toContain(part);
    await settle();
    expect(app.ctx.notices.list().some((n) => n.key === 'files-save')).toBe(true);
  });
});

describe('US-111 new_script', () => {
  test('US-111-AC1: new_script opens the system dialog and answers at once; the chosen name creates and opens the script as US-010 says', async () => {
    const app = await openLate();
    const { ask, choose } = holdDialog(app);
    expect(await ok(app, 'new_script', { beats: 'story-spine' })).toEqual({ status: 'waiting_for_writer' });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0]).toMatch(/\.fountain$/);
    expect(filesFor(app.ctx).state().path).toBe(app.path);
    // The writer picks a name and folder.
    await choose('/w/Night Bus.fountain');
    expect(filesFor(app.ctx).state().path).toBe('/w/Night Bus.fountain');
    const text = app.platform.fs.textOf('/w/Night Bus.fountain')!;
    expect(text.split('\n')[0]).toBe('Title: Night Bus');
    expect(text).toContain('## Once upon a time');
    expect(document.querySelector('[aria-label="Script"]')).toBeTruthy();
    // Default beats: free.
    ask.mockRestore();
    const ask2 = answerDialog(app, '/w/Plain.fountain');
    expect(await ok(app, 'new_script')).toEqual({ status: 'waiting_for_writer' });
    await settle();
    expect(ask2).toHaveBeenCalled();
    expect(app.platform.fs.textOf('/w/Plain.fountain')).toBe('Title: Plain\n');
  });

  test('US-111-AC1: when the writer cancels the dialog nothing is created and the open script stays', async () => {
    const app = await openLate();
    answerDialog(app, null);
    const before = state(app);
    expect(await ok(app, 'new_script', {})).toEqual({ status: 'waiting_for_writer' });
    await settle();
    expect(filesFor(app.ctx).state().path).toBe(app.path);
    expect(state(app)).toEqual(before);
  });

  test('US-111-AC2: the open script\'s pending save completes first; pending suggestions are dropped once the new script opens', async () => {
    const app = await openLate();
    await ok(app, 'suggest_beat', { title: 'Because of that' });
    await type('Zed ');
    expect(app.platform.fs.textOf(app.path)).not.toContain('Zed ');
    answerDialog(app, '/w/Next.fountain');
    await ok(app, 'new_script', { beats: 'free' });
    await settle();
    expect(app.platform.fs.textOf(app.path)).toContain('Zed ');
    expect(filesFor(app.ctx).state().path).toBe('/w/Next.fountain');
    expect(suggestionsFor(app.ctx).items()).toEqual([]);
  });

  test('US-111-AC3: works with no script open and with the setting on; an unknown template is invalid_input; a second call while the dialog is open is busy', async () => {
    const none = await noScript();
    await act(async () => none.ctx.settings.set(DIRECT, true));
    const { ask, choose } = holdDialog(none);
    expect(code(await call(none, 'new_script', { beats: 'no-such-template' }))).toBe('invalid_input');
    expect(ask).not.toHaveBeenCalled();
    expect(await ok(none, 'new_script', { beats: 'free' })).toEqual({ status: 'waiting_for_writer' });
    expect(code(await call(none, 'new_script', { beats: 'free' }))).toBe('busy');
    expect(ask).toHaveBeenCalledTimes(1);
    await choose('/w/First.fountain');
    expect(filesFor(none.ctx).state().path).toBe('/w/First.fountain');
    // The dialog is closed: another call is allowed again.
    ask.mockRestore();
    answerDialog(none, null);
    expect(await ok(none, 'new_script')).toEqual({ status: 'waiting_for_writer' });
    await settle();
  });

  test('US-111-AC3: while the writer\'s own New script dialog is open, new_script is busy and opens no second dialog', async () => {
    const app = await openLate();
    const { ask, choose } = holdDialog(app);
    const { showNewScriptPanel } = await import('../../../src/features/files/NewScriptPanel');
    await act(async () => showNewScriptPanel(app.ctx));
    await settle();
    const { fireEvent, screen, within } = await import('@testing-library/react');
    await act(async () => fireEvent.click(within(screen.getByRole('region', { name: 'New script' })).getByRole('button', { name: 'Choose name and folder' })));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(code(await call(app, 'new_script', {}))).toBe('busy');
    expect(ask).toHaveBeenCalledTimes(1);
    await choose(null);
    // The writer cancelled: the assistant may start one now.
    ask.mockRestore();
    answerDialog(app, null);
    expect(await ok(app, 'new_script')).toEqual({ status: 'waiting_for_writer' });
    await settle();
  });
});
