// @vitest-environment jsdom
// US-104: suggestions wait for the writer. Every refusal creates nothing and changes nothing.
import { describe, expect, test } from 'vitest';
import { scenes, beats } from '../../../src/core/derive';
import { layout } from '../../../src/core/layout';
import { suggestionsFor } from '../../../src/features/assistant';
import type { AssistantRequest } from '../../../src/platform/types';
import { call, code, editor, ok, openLate, state } from './support';

type App = Awaited<ReturnType<typeof openLate>>;

async function setup(opts: Parameters<typeof openLate>[0] = {}) {
  const app = await openLate(opts);
  const model = editor().model();
  const l = layout(model, { paper: model.paper ?? 'letter' });
  const sc = scenes(model, l);
  const bt = beats(model, l);
  const hash = async (n: number) => (await ok<{ hash: string }>(app, 'read_scene', { number: n })).hash;
  return { app, sc, bt, hash };
}

const items = (app: App) => suggestionsFor(app.ctx).items();

/** Calls a tool expecting a refusal; asserts nothing was created and nothing changed. */
async function refused(app: App, tool: Parameters<typeof call>[1], args: AssistantRequest['args'], expected: string) {
  const before = { ...state(app), count: items(app).length };
  const out = await call(app, tool, args);
  expect([tool, code(out)]).toEqual([tool, expected]);
  expect({ ...state(app), count: items(app).length }).toEqual(before);
}

describe('US-104 suggesting', () => {
  test('US-104-AC1: each suggest tool creates exactly one pending suggestion from "AI assistant"; nothing else changes', async () => {
    const { app, sc, bt, hash } = await setup();
    const before = state(app);
    const h1 = await hash(1);
    const calls: [Parameters<typeof call>[1], AssistantRequest['args'], string][] = [
      ['suggest_scene_body', { sceneId: sc[0]!.id, baseHash: h1, body: 'Maya counts the pages twice.\n' }, 'scene_body'],
      ['suggest_new_scene', { afterSceneId: sc[0]!.id, baseHash: h1, heading: 'int. stairwell - night', body: 'Dev waits.\n', summary: 'A pause.' }, 'new_scene'],
      ['suggest_scene_summary', { sceneId: sc[0]!.id, baseHash: h1, summary: 'They meet.' }, 'scene_summary'],
      ['suggest_beat', { title: 'Because of that', description: 'Things go wrong.' }, 'beat'],
      ['suggest_scene_heading', { sceneId: sc[0]!.id, baseHash: h1, heading: 'INT. LAUNDROMAT - LATE NIGHT' }, 'scene_heading'],
    ];
    for (const [i, [tool, args, kind]] of calls.entries()) {
      const out = await ok<{ suggestionId: string; status: string }>(app, tool, args);
      expect(out).toEqual({ suggestionId: expect.any(String), status: 'pending' });
      const list = items(app);
      expect(list).toHaveLength(i + 1);
      expect(list[i]!.suggestion).toMatchObject({ id: out.suggestionId, kind, source: 'ai_assistant' });
      expect(list[i]!.status).toBe('pending');
    }
    expect(new Set(items(app).map((x) => x.suggestion.id)).size).toBe(5);
    // A new scene in a beat, too.
    await ok(app, 'suggest_new_scene', { atBeatId: bt[1]!.id, heading: 'EXT. STREET - NIGHT', body: '' });
    expect(items(app)).toHaveLength(6);
    expect(state(app)).toEqual(before);
    // Heading text is stored upper-case (US-023).
    expect(items(app)[1]!.suggestion).toMatchObject({ heading: 'INT. STAIRWELL - NIGHT' });
  });

  test('US-104-AC2: a scene tool needs baseHash; a different hash is stale_base and creates nothing', async () => {
    const { app, sc, hash } = await setup();
    const wrong = (await hash(2)) as string;
    const id = sc[0]!.id;
    await refused(app, 'suggest_scene_body', { sceneId: id, baseHash: wrong, body: 'x\n' }, 'stale_base');
    await refused(app, 'suggest_new_scene', { afterSceneId: id, baseHash: wrong, heading: 'INT. A - DAY', body: '' }, 'stale_base');
    await refused(app, 'suggest_scene_summary', { sceneId: id, baseHash: wrong, summary: 's' }, 'stale_base');
    await refused(app, 'suggest_scene_heading', { sceneId: id, baseHash: wrong, heading: 'INT. B - DAY' }, 'stale_base');
    await refused(app, 'suggest_scene_body', { sceneId: id, body: 'x\n' }, 'invalid_input');
    await refused(app, 'suggest_new_scene', { afterSceneId: id, heading: 'INT. A - DAY', body: '' }, 'invalid_input');
  });

  test('US-104-AC3: an unknown sceneId or beatId is not_found and creates nothing', async () => {
    const { app, hash } = await setup();
    const h = await hash(1);
    await refused(app, 'suggest_scene_body', { sceneId: 'zz9', baseHash: h, body: 'x\n' }, 'not_found');
    await refused(app, 'suggest_scene_summary', { sceneId: 'zz9', baseHash: h, summary: 's' }, 'not_found');
    await refused(app, 'suggest_scene_heading', { sceneId: 'zz9', baseHash: h, heading: 'INT. A - DAY' }, 'not_found');
    await refused(app, 'suggest_new_scene', { afterSceneId: 'zz9', baseHash: h, heading: 'INT. A - DAY', body: '' }, 'not_found');
    await refused(app, 'suggest_new_scene', { atBeatId: 'zz9', heading: 'INT. A - DAY', body: '' }, 'not_found');
    await refused(app, 'suggest_beat', { title: 'T', beforeBeatId: 'zz9' }, 'not_found');
  });

  test('US-104-AC4: a body with a heading, beat, act, title page, scratchpad, or paper is invalid_input; line breaks in heading or title too; summary breaks become spaces', async () => {
    const { app, sc, hash } = await setup();
    const h = await hash(1);
    const id = sc[0]!.id;
    const bad = [
      'Maya waits.\n\nINT. KITCHEN - DAY\n\nShe eats.\n',
      'Maya waits.\n\n## A beat\n\nShe eats.\n',
      'Maya waits.\n\n# ACT TWO\n\nShe eats.\n',
      'Title: Another script\n\nMaya waits.\n',
      'Maya waits.\n\n/* page-one\nscratchpad:\nsecret plan\n*/\n',
      'Maya waits.\n\n/* page-one\npaper: a4\n*/\n',
    ];
    for (const body of bad) {
      await refused(app, 'suggest_scene_body', { sceneId: id, baseHash: h, body }, 'invalid_input');
      await refused(app, 'suggest_new_scene', { afterSceneId: id, baseHash: h, heading: 'INT. A - DAY', body }, 'invalid_input');
    }
    await refused(app, 'suggest_scene_heading', { sceneId: id, baseHash: h, heading: 'INT. A\nINT. B' }, 'invalid_input');
    await refused(app, 'suggest_new_scene', { afterSceneId: id, baseHash: h, heading: 'INT. A\r\n- DAY', body: '' }, 'invalid_input');
    await refused(app, 'suggest_beat', { title: 'Two\nlines' }, 'invalid_input');
    // A summary's line breaks become spaces (as US-054-AC2).
    await ok(app, 'suggest_scene_summary', { sceneId: id, baseHash: h, summary: 'First line\nsecond line\r\nthird' });
    expect(items(app).at(-1)!.suggestion).toMatchObject({ kind: 'scene_summary', summary: 'First line second line third' });
    // A plain body with dialogue is accepted.
    await ok(app, 'suggest_scene_body', { sceneId: id, baseHash: h, body: 'Maya waits.\n\nDEV\nHi.\n' });
  });

  test('US-104-AC5: with 20 pending or stale another is limit_reached; text over 64 KiB of UTF-8 is too_large', async () => {
    const { app, hash } = await setup();
    const h = await hash(1);
    const sceneId = editor().model().blocks.find((b) => b.kind === 'element' && b.type === 'scene_heading')!.id;
    // Over 64 KiB in UTF-8 while under 65,536 characters: 40,000 two-byte characters.
    await refused(app, 'suggest_scene_body', { sceneId, baseHash: h, body: 'é'.repeat(40000) + '\n' }, 'too_large');
    for (let i = 0; i < 20; i++) await ok(app, 'suggest_beat', { title: `Beat ${i}` });
    expect(items(app)).toHaveLength(20);
    await refused(app, 'suggest_beat', { title: 'One too many' }, 'limit_reached');
    await refused(app, 'suggest_scene_summary', { sceneId, baseHash: h, summary: 's' }, 'limit_reached');
  });

  test('US-104-AC6: a script shown read-only (encoding error) returns read_only for every suggest tool', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('INT. ROOM - DAY\n\nShe waits.\n\n'), 0xff, 0xfe, 0x0a]);
    const app = await openLate({ text: bytes });
    const args = { sceneId: 'b1', baseHash: '0'.repeat(64), body: 'x\n', heading: 'INT. A - DAY', summary: 's', title: 'T' };
    await refused(app, 'suggest_scene_body', { sceneId: args.sceneId, baseHash: args.baseHash, body: args.body }, 'read_only');
    await refused(app, 'suggest_new_scene', { afterSceneId: args.sceneId, baseHash: args.baseHash, heading: args.heading, body: '' }, 'read_only');
    await refused(app, 'suggest_scene_summary', { sceneId: args.sceneId, baseHash: args.baseHash, summary: args.summary }, 'read_only');
    await refused(app, 'suggest_beat', { title: args.title }, 'read_only');
    await refused(app, 'suggest_scene_heading', { sceneId: args.sceneId, baseHash: args.baseHash, heading: args.heading }, 'read_only');
    // Reading still works.
    expect(code(await call(app, 'read_script'))).toBe('ok');
  });
});
