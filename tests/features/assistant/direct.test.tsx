// @vitest-environment jsdom
// US-108: "Let AI write without asking". With it on, each suggest tool applies its edit at once through the
// Accept path (one undo step); the same refusals still apply. With it off, nothing changes from US-104.
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { beats, scenes } from '../../../src/core/derive';
import { write } from '../../../src/core/fountain';
import { applySuggestion, suggestionsFor } from '../../../src/features/assistant';
import { NO_LAYOUT } from '../../../src/features/assistant/anchors';
import { undoScript } from '../../../src/features/editor';
import type { AssistantRequest } from '../../../src/platform/types';
import { advance, call, code, editor, LATE, logText, ok, openLate, settle, state } from './support';

type App = Awaited<ReturnType<typeof openLate>>;
type Tool = Parameters<typeof call>[1];
const DIRECT = 'assistant.writeWithoutAsking';
const items = (app: App) => suggestionsFor(app.ctx).items();
const hash = async (app: App, n: number) => (await ok<{ hash: string }>(app, 'read_scene', { number: n })).hash;

async function direct(app: App, on = true) {
  await act(async () => app.ctx.settings.set(DIRECT, on));
}

async function undo() {
  await act(async () => {
    const v = editor().view;
    undoScript(v.state, v.dispatch);
  });
}

/** One of the five script-edit calls against the document as it is now. */
async function edit(app: App, i: number): Promise<[Tool, AssistantRequest['args']]> {
  const model = editor().model();
  const sc = scenes(model, NO_LAYOUT);
  const bt = beats(model, NO_LAYOUT);
  const h1 = await hash(app, 1);
  const all: [Tool, AssistantRequest['args']][] = [
    ['suggest_scene_body', { sceneId: sc[0]!.id, baseHash: h1, body: 'Maya counts the pages twice.\n' }],
    ['suggest_new_scene', { afterSceneId: sc[0]!.id, baseHash: h1, heading: 'int. stairwell - night', body: 'Dev waits.\n', summary: 'A pause.' }],
    ['suggest_scene_summary', { sceneId: sc[0]!.id, baseHash: h1, summary: 'They meet.' }],
    ['suggest_beat', { title: 'Because of that', description: 'Things go wrong.', beforeBeatId: bt[2]!.id }],
    ['suggest_scene_heading', { sceneId: sc[0]!.id, baseHash: h1, heading: 'INT. LAUNDROMAT - LATE NIGHT' }],
  ];
  return all[i]!;
}

describe('US-108 direct write', () => {
  test('US-108-AC2: with the setting off every suggest tool still creates a pending suggestion and changes nothing', async () => {
    const app = await openLate();
    expect(app.ctx.settings.get(DIRECT)).toBe(false);
    const before = state(app);
    const list = [await edit(app, 0), await edit(app, 1), await edit(app, 2), await edit(app, 3), await edit(app, 4)];
    list.push(['suggest_title_page', { title: 'Another Title' }]);
    for (const [tool, args] of list) {
      expect([tool, await ok(app, tool, args)]).toEqual([tool, { suggestionId: expect.any(String), status: 'pending' }]);
    }
    expect(items(app)).toHaveLength(6);
    expect(items(app).every((i) => i.status === 'pending')).toBe(true);
    expect(state(app)).toEqual(before);
  });

  test('US-108-AC3: with it on each script edit is applied at once as Accept would, one undo step, nothing listed, status "applied"', async () => {
    const app = await openLate();
    for (let i = 0; i < 5; i++) {
      // What Accept gives: the same call as a suggestion, applied to the document now.
      await direct(app, false);
      const [tool, args] = await edit(app, i);
      const { suggestionId } = await ok<{ suggestionId: string }>(app, tool, args);
      const pending = items(app).find((x) => x.suggestion.id === suggestionId)!.suggestion;
      const expected = write(applySuggestion(editor().model(), pending)!);
      await act(async () => suggestionsFor(app.ctx).reject(suggestionId));

      await direct(app, true);
      const before = state(app);
      const out = await ok<{ suggestionId: string; status: string }>(app, tool, args);
      expect([tool, out]).toEqual([tool, { suggestionId: expect.any(String), status: 'applied' }]);
      expect(items(app)).toEqual([]);
      const after = state(app);
      expect([tool, after.doc]).toEqual([tool, expected]);
      expect(after.undo).toBe(before.undo! + 1);
      // One Undo restores the previous document exactly.
      await undo();
      expect(state(app).doc).toBe(before.doc);
      // Applied again for the next step, so the edits build on each other.
      expect((await ok<{ status: string }>(app, tool, (await edit(app, i))[1])).status).toBe('applied');
    }
    expect(state(app).doc).toContain('INT. LAUNDROMAT - LATE NIGHT');
    expect(state(app).doc).toContain('INT. STAIRWELL - NIGHT');
  });

  test('US-108-AC4: with it on, stale_base, not_found, invalid_input, too_large, and read_only still refuse and change nothing; limit_reached does not apply', async () => {
    const app = await openLate();
    // 20 suggestions waiting, made with the setting off.
    for (let i = 0; i < 20; i++) await ok(app, 'suggest_beat', { title: `Beat ${i}` });
    await direct(app);
    const before = { ...state(app), count: items(app).length };
    const [, args] = await edit(app, 0);
    const wrong = await hash(app, 2);
    const refusals: [Tool, AssistantRequest['args'], string][] = [
      ['suggest_scene_body', { ...args, baseHash: wrong }, 'stale_base'],
      ['suggest_scene_heading', { sceneId: args.sceneId!, baseHash: wrong, heading: 'INT. X - DAY' }, 'stale_base'],
      ['suggest_scene_body', { ...args, sceneId: 'zz9' }, 'not_found'],
      ['suggest_beat', { title: 'T', beforeBeatId: 'zz9' }, 'not_found'],
      ['suggest_scene_body', { ...args, body: 'Maya waits.\n\nINT. KITCHEN - DAY\n\nShe eats.\n' }, 'invalid_input'],
      ['suggest_beat', { title: 'Two\nlines' }, 'invalid_input'],
      ['suggest_scene_body', { ...args, body: 'é'.repeat(40000) + '\n' }, 'too_large'],
    ];
    for (const [tool, a, expected] of refusals) {
      expect([tool, code(await call(app, tool, a))]).toEqual([tool, expected]);
      expect({ ...state(app), count: items(app).length }).toEqual(before);
    }
    // Nothing waits, so the pending limit does not apply.
    expect(await ok(app, 'suggest_beat', { title: 'One more' })).toEqual({ suggestionId: expect.any(String), status: 'applied' });
    expect(items(app)).toHaveLength(20);

    // Read-only.
    const bytes = new Uint8Array([...new TextEncoder().encode('INT. ROOM - DAY\n\nShe waits.\n\n'), 0xff, 0xfe, 0x0a]);
    const ro = await openLate({ text: bytes });
    await direct(ro);
    const roBefore = state(ro);
    expect(code(await call(ro, 'suggest_beat', { title: 'T' }))).toBe('read_only');
    expect(code(await call(ro, 'suggest_title_page', { title: 'T' }))).toBe('read_only');
    expect(state(ro)).toEqual(roBefore);
  });

  test('US-108-AC5: with it on the normal save writes an applied edit after the save debounce; the feature does not write', async () => {
    const app = await openLate();
    await direct(app);
    const [tool, args] = await edit(app, 4);
    const writes = app.writes.mock.calls.length;
    expect((await ok<{ status: string }>(app, tool, args)).status).toBe('applied');
    expect(app.writes.mock.calls.length).toBe(writes);
    expect(app.platform.fs.textOf(app.path)).toBe(LATE);
    await advance(app.platform, SAVE_DEBOUNCE_MS);
    expect(app.platform.fs.textOf(app.path)).toContain('INT. LAUNDROMAT - LATE NIGHT');
    expect(app.writes.mock.calls.length).toBe(writes + 1);
  });

  test('US-108-AC8: the log records each applied edit by kind and each call by tool and result, never script text or notes', async () => {
    const app = await openLate();
    await direct(app);
    const SECRET = 'Pelican umbrellas whisper at midnight.';
    const NOTE = 'Because the pelican matters.';
    const [, args] = await edit(app, 0);
    await ok(app, 'suggest_scene_body', { ...args, body: `${SECRET}\n`, note: NOTE });
    await ok(app, 'suggest_title_page', { title: 'Pelican Night', note: NOTE });
    await settle();
    const log = await logText(app);
    expect(log).toContain('suggestion action=applied kind=scene_body');
    expect(log).toContain('assistant_call tool=suggest_scene_body result=ok');
    expect(log).toContain('suggestion action=applied kind=title_page');
    expect(log).toContain('assistant_call tool=suggest_title_page result=ok');
    for (const t of [SECRET, NOTE, 'Pelican', 'Maya waits with the pages']) expect(log).not.toContain(t);
  });

  test('US-108-AC9: turning the setting on does not apply suggestions already pending', async () => {
    const app = await openLate();
    const [tool, args] = await edit(app, 4);
    await ok(app, tool, args);
    const before = state(app);
    await direct(app);
    expect(items(app).map((i) => i.status)).toEqual(['pending']);
    expect(state(app)).toEqual(before);
  });

  test('US-108-AC4: when the scene changes while the call is being checked, the result is stale_base, not internal, and nothing applies', async () => {
    const app = await openLate();
    await direct(app);
    const [tool, args] = await edit(app, 4);
    const get = app.ctx.settings.get.bind(app.ctx.settings);
    let touched = false;
    // The direct-write setting is read after the hash check: the writer types in scene 1 at that moment.
    app.ctx.settings.get = ((key: string) => {
      if (key === DIRECT && !touched) {
        touched = true;
        const v = editor().view;
        let pos = -1;
        v.state.doc.forEach((node, off) => {
          if (pos < 0 && node.attrs.id === args.sceneId) pos = off + 1;
        });
        v.dispatch(v.state.tr.insertText('X', pos));
      }
      return get(key);
    }) as typeof app.ctx.settings.get;
    const before = state(app);
    expect(code(await call(app, tool, args))).toBe('stale_base');
    expect(touched).toBe(true);
    // Only the writer's typing changed the script: one undo step, and no new heading.
    expect(state(app).undo).toBe(before.undo! + 1);
    expect(state(app).doc).not.toContain('LATE NIGHT');
    expect(state(app).doc).toContain('XINT. LAUNDROMAT - NIGHT');
    expect(items(app)).toEqual([]);
  });

  test('US-108-AC10: the settings are checked again right before the edit: "Allow AI assistants" turned off is disabled; "Let AI write without asking" turned off leaves a pending suggestion', async () => {
    const app = await openLate();
    await direct(app);
    const get = app.ctx.settings.get.bind(app.ctx.settings);
    let enabledReads = 0;
    let allowOff = true;
    app.ctx.settings.get = ((key: string) => {
      // The first read is the check before the call runs; any later one is after the hash check.
      if (key === 'assistant.enabled' && allowOff && ++enabledReads > 1) return false;
      return get(key);
    }) as typeof app.ctx.settings.get;
    const before = state(app);
    const [tool, args] = await edit(app, 4);
    enabledReads = 0;
    expect(code(await call(app, tool, args))).toBe('disabled');
    expect(enabledReads).toBeGreaterThan(1);
    expect(state(app)).toEqual(before);
    expect(items(app)).toEqual([]);

    // Write-without-asking turned off meanwhile: the edit waits as a suggestion.
    allowOff = false;
    app.ctx.settings.get = ((key: string) => (key === DIRECT ? false : get(key))) as typeof app.ctx.settings.get;
    expect(await ok(app, tool, args)).toEqual({ suggestionId: expect.any(String), status: 'pending' });
    expect(state(app)).toEqual(before);
    expect(items(app)).toHaveLength(1);
  });
});
