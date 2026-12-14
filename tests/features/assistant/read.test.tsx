// @vitest-environment jsdom
// US-103: the assistant reads the open script. Every number comes from src/core/derive.
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { beats, emptyBeatCount, formatEighths, scenes, wordCount } from '../../../src/core/derive';
import { write } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import { doc, type Doc } from '../../../src/core/model';
import { sha256Hex } from '../../../src/core/sync';
import { createFakePlatform } from '../../../src/platform/fake';
import type { AssistantToolName } from '../../../src/platform/types';
import { launch } from '../files/support';
import { call, code, editor, ok, openLate, settle, state } from './support';

/** The scene's text as CONTRACTS.md 11.6 defines it, built here from the scene's block ids. */
function expectedSceneText(model: Doc, blockIds: string[]): string {
  const blocks = blockIds.map((id) => model.blocks.find((b) => b.id === id)!);
  return write(doc({ titlePage: [], scratchpad: '', paper: null, eol: model.eol }, ...blocks));
}

const derived = (model: Doc) => {
  const l = layout(model, { paper: model.paper ?? 'letter' });
  return { l, scenes: scenes(model, l), beats: beats(model, l) };
};

const TOOLS: AssistantToolName[] = [
  'get_script_summary', 'read_scene', 'read_script', 'list_suggestions', 'suggest_scene_body',
  'suggest_new_scene', 'suggest_scene_summary', 'suggest_beat', 'suggest_scene_heading',
];

describe('US-103 reading', () => {
  test('US-103-AC1: get_script_summary returns title, 6 scenes, 7 beats, labels and counts equal to src/core/derive', async () => {
    const app = await openLate();
    const model = editor().model();
    const d = derived(model);
    const out = await ok<Record<string, unknown>>(app, 'get_script_summary');
    expect(out.title).toBe('The Late Shift');
    expect(out.emptyBeats).toBe('2 of 7 beats have no scenes yet');
    expect(out.emptyBeats).toBe(emptyBeatCount(model).label);
    expect(out.pageCount).toBe(d.l.pages.length);
    expect(out.wordCount).toBe(wordCount(model));
    expect(out.pendingSuggestions).toBe(0);
    const expectedScenes = await Promise.all(
      d.scenes.map(async (s) => ({
        id: s.id, number: s.number, heading: s.heading, summary: s.summary, storyline: s.storyline, fixed: s.fixed,
        beatId: s.beatId, page: s.page, length: formatEighths(s.eighths), hash: await sha256Hex(expectedSceneText(model, s.blockIds)),
      })),
    );
    expect(d.scenes).toHaveLength(6);
    expect(out.scenes).toEqual(expectedScenes);
    expect(d.beats).toHaveLength(7);
    expect(out.beats).toEqual(
      d.beats.map((b) => ({ id: b.id, number: b.number, title: b.title, description: b.description, status: b.status, length: formatEighths(b.eighths), sceneIds: b.sceneIds })),
    );
    // A pending suggestion is counted.
    const s1 = d.scenes[0]!;
    await ok(app, 'suggest_scene_summary', { sceneId: s1.id, baseHash: expectedScenes[0]!.hash, summary: 'A new summary.' });
    expect((await ok<{ pendingSuggestions: number }>(app, 'get_script_summary')).pendingSuggestions).toBe(1);
  });

  test('US-103-AC2: read_scene by sceneId or number returns write of exactly the scene blocks and its hash; unknown is not_found', async () => {
    const app = await openLate();
    const model = editor().model();
    const s = derived(model).scenes[2]!;
    const text = expectedSceneText(model, s.blockIds);
    expect(text.startsWith('INT. NIGHT BUS - LATER')).toBe(true);
    const hash = await sha256Hex(text);
    const byId = await ok(app, 'read_scene', { sceneId: s.id });
    expect(byId).toEqual({ id: s.id, number: 3, heading: 'INT. NIGHT BUS - LATER', hash, text });
    expect(await ok(app, 'read_scene', { number: 3 })).toEqual(byId);
    expect(code(await call(app, 'read_scene', { number: 7 }))).toBe('not_found');
    expect(code(await call(app, 'read_scene', { sceneId: 'nope' }))).toBe('not_found');
    // Not exactly one of the two.
    expect(code(await call(app, 'read_scene', {}))).toBe('invalid_input');
    expect(code(await call(app, 'read_scene', { sceneId: s.id, number: 3 }))).toBe('invalid_input');
  });

  test('US-103-AC3: read_script returns write of the document now, unsaved edits included, and its hash', async () => {
    const app = await openLate();
    await act(async () => {
      const v = editor().view;
      v.dispatch(v.state.tr.insertText('UNSAVEDWORD ', 2));
    });
    const before = state(app);
    expect(before.doc).toContain('UNSAVEDWORD');
    expect(before.file).not.toContain('UNSAVEDWORD');
    const out = await ok<{ text: string; hash: string; sceneCount: number }>(app, 'read_script');
    expect(out.text).toBe(before.doc);
    expect(out.hash).toBe(await sha256Hex(before.doc!));
    expect(out.sceneCount).toBe(6);
  });

  test('US-103-AC4: list_suggestions returns pending and stale suggestions in creation order with id, kind, status, targets, note', async () => {
    const app = await openLate();
    const model = editor().model();
    const d = derived(model);
    const [s1, s2] = d.scenes;
    const h1 = await sha256Hex(expectedSceneText(model, s1!.blockIds));
    const h2 = await sha256Hex(expectedSceneText(model, s2!.blockIds));
    const a = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: s2!.id, baseHash: h2, heading: 'EXT. CAR PARK - CONTINUOUS', note: 'Clearer place.' });
    const b = await ok<{ suggestionId: string }>(app, 'suggest_beat', { title: 'A new turn', beforeBeatId: d.beats[4]!.id });
    const c = await ok<{ suggestionId: string }>(app, 'suggest_scene_summary', { sceneId: s1!.id, baseHash: h1, summary: 'Shorter.' });
    // Scene 2 changes in the editor: its suggestion becomes stale and stays listed.
    await act(async () => {
      const v = editor().view;
      let pos = -1;
      v.state.doc.forEach((n, off) => {
        if (pos < 0 && n.attrs.id === s2!.id) pos = off + 1;
      });
      v.dispatch(v.state.tr.insertText('X', pos));
    });
    const out = await ok<{ suggestions: unknown[] }>(app, 'list_suggestions');
    expect(out.suggestions).toEqual([
      { id: a.suggestionId, kind: 'scene_heading', status: 'stale', label: 'Heading of scene 2', sceneId: s2!.id, beatId: null, note: 'Clearer place.' },
      { id: b.suggestionId, kind: 'beat', status: 'pending', label: 'New beat before beat 5', sceneId: null, beatId: d.beats[4]!.id, note: '' },
      { id: c.suggestionId, kind: 'scene_summary', status: 'pending', label: 'Summary of scene 1', sceneId: s1!.id, beatId: null, note: '' },
    ]);
  });

  test('US-103-AC5: with no script open every tool returns no_script', async () => {
    const platform = createFakePlatform();
    await platform.fs.appData.write('settings', 'settings.json', JSON.stringify({ 'assistant.enabled': true }));
    const app = await launch({ platform });
    for (const tool of TOOLS) {
      let out;
      await act(async () => {
        out = await platform.assistant.call(tool, {});
      });
      expect([tool, out]).toEqual([tool, { error: { code: 'no_script', message: expect.any(String) } }]);
    }
    await settle();
    void app;
  });

  test('US-103-AC6: read tools change nothing: the document, the file, and the undo depth are the same before and after', async () => {
    const app = await openLate();
    // An unsaved edit first, so the undo depth is not trivially zero.
    await act(async () => {
      const v = editor().view;
      v.dispatch(v.state.tr.insertText('Z', 2));
    });
    const before = state(app);
    expect(before.undo).toBeGreaterThan(0);
    await ok(app, 'get_script_summary');
    await ok(app, 'read_scene', { number: 1 });
    await ok(app, 'read_script');
    await ok(app, 'list_suggestions');
    expect(state(app)).toEqual(before);
  });
});
