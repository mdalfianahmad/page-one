// @vitest-environment jsdom
// US-105: the writer accepts or rejects each suggestion. Accept is one undo step through the editor.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { suggestionsFor } from '../../../src/features/assistant';
import { undoScript } from '../../../src/features/editor';
import { filesFor } from '../../../src/features/files/controller';
import { advance, call, editor, ok, openLate, settle, state } from './support';

type App = Awaited<ReturnType<typeof openLate>>;
const store = (app: App) => suggestionsFor(app.ctx);
const ids = (app: App) => store(app).items().map((i) => i.suggestion.id);
const hash = async (app: App, n: number) => (await ok<{ hash: string }>(app, 'read_scene', { number: n })).hash;
const sceneId = async (app: App, n: number) => (await ok<{ id: string }>(app, 'read_scene', { number: n })).id;
const sceneTextOf = async (app: App, n: number) => (await ok<{ text: string }>(app, 'read_scene', { number: n })).text;

async function undo() {
  await act(async () => {
    const v = editor().view;
    undoScript(v.state, v.dispatch);
  });
}

/** Types one character at the start of the scene's heading. */
async function touchScene(app: App, n: number) {
  const id = await sceneId(app, n);
  await act(async () => {
    const v = editor().view;
    let pos = -1;
    v.state.doc.forEach((node, off) => {
      if (pos < 0 && node.attrs.id === id) pos = off + 1;
    });
    v.dispatch(v.state.tr.insertText('X', pos));
  });
}

describe('US-105 review', () => {
  test('US-105-AC2: Accept applies as one undo step; one Undo restores the document exactly; the suggestion does not return', async () => {
    const app = await openLate();
    const id = await sceneId(app, 1);
    const { suggestionId } = await ok<{ suggestionId: string }>(app, 'suggest_scene_body', {
      sceneId: id, baseHash: await hash(app, 1), body: 'Maya counts the pages twice.\n\nDEV\nAgain?\n',
    });
    const before = state(app);
    let r: string | undefined;
    await act(async () => void (r = store(app).accept(suggestionId)));
    expect(r).toBe('accepted');
    const after = state(app);
    expect(after.doc).toContain('Maya counts the pages twice.');
    expect(after.doc).not.toContain('Rows of machines hum.');
    expect(await sceneTextOf(app, 1)).toBe('INT. LAUNDROMAT - NIGHT\n\n= Maya waits with the pages. Dev turns up late and soaked, carrying a bag that clinks.\n\n[[storyline: The bag]]\n\nMaya counts the pages twice.\n\nDEV\nAgain?\n');
    expect(after.doc).toContain('DEV\nAgain?\n\n## Every day\n');
    expect(after.undo).toBe(before.undo! + 1);
    expect(ids(app)).toEqual([]);
    await undo();
    expect(state(app).doc).toBe(before.doc);
    expect(ids(app)).toEqual([]);
    expect((await ok<{ suggestions: unknown[] }>(app, 'list_suggestions')).suggestions).toEqual([]);
  });

  test('US-105-AC3: after Accept the normal save writes the change after the save debounce; the feature never writes the file', async () => {
    const app = await openLate();
    const { suggestionId } = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', {
      sceneId: await sceneId(app, 3), baseHash: await hash(app, 3), heading: 'INT. NIGHT BUS - MUCH LATER',
    });
    const writesBefore = app.writes.mock.calls.length;
    await act(async () => void store(app).accept(suggestionId));
    expect(app.writes.mock.calls.length).toBe(writesBefore);
    expect(app.platform.fs.textOf(app.path)).not.toContain('MUCH LATER');
    await advance(app.platform, SAVE_DEBOUNCE_MS);
    expect(app.platform.fs.textOf(app.path)).toContain('INT. NIGHT BUS - MUCH LATER');
    expect(app.writes.mock.calls.length).toBe(writesBefore + 1);
    // No file-writing call anywhere in the feature's source.
    const dir = join(__dirname, '../../../src/features/assistant');
    const files = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? files(join(d, n)) : [join(d, n)]));
    const writers = files(dir).filter((f) => /writeAtomic|writeSibling|snapshots\.write|appData\.(write|append)/.test(readFileSync(f, 'utf8')));
    expect(writers).toEqual([]);
  });

  test('US-105-AC4: Reject removes the suggestion and changes nothing else', async () => {
    const app = await openLate();
    const a = await ok<{ suggestionId: string }>(app, 'suggest_beat', { title: 'Because of that' });
    const b = await ok<{ suggestionId: string }>(app, 'suggest_beat', { title: 'Until finally' });
    const before = state(app);
    await act(async () => store(app).reject(a.suggestionId));
    expect(ids(app)).toEqual([b.suggestionId]);
    expect(state(app)).toEqual(before);
  });

  test('US-105-AC5: Accept all applies pending ones in creation order, each its own undo step, rechecking staleness; stale stay; notice "<a> accepted, <s> stale"', async () => {
    const app = await openLate();
    const [h1, h2, h3] = [await hash(app, 1), await hash(app, 2), await hash(app, 3)];
    const [i1, i2, i3] = [await sceneId(app, 1), await sceneId(app, 2), await sceneId(app, 3)];
    const a = await ok<{ suggestionId: string }>(app, 'suggest_scene_summary', { sceneId: i1, baseHash: h1, summary: 'They meet at last.' });
    const b = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: i2, baseHash: h2, heading: 'EXT. CAR PARK - CONTINUOUS' });
    // Same scene as `a`: stale once `a` is accepted, so it must be skipped by the re-check.
    const c = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: i1, baseHash: h1, heading: 'INT. LAUNDROMAT - 2 AM' });
    const d = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: i3, baseHash: h3, heading: 'INT. NIGHT BUS - 3 AM' });
    await touchScene(app, 2); // `b` is stale before Accept all
    const before = state(app);
    let r: { accepted: number; stale: number } | undefined;
    await act(async () => void (r = store(app).acceptAll()));
    expect(r).toEqual({ accepted: 2, stale: 2 });
    const now = state(app);
    expect(now.doc).toContain('= They meet at last.');
    expect(now.doc).toContain('INT. NIGHT BUS - 3 AM');
    expect(now.doc).not.toContain('CAR PARK');
    expect(now.doc).not.toContain('2 AM');
    expect(now.undo).toBe(before.undo! + 2);
    expect(ids(app)).toEqual([b.suggestionId, c.suggestionId]);
    expect(store(app).items().map((i) => i.status)).toEqual(['stale', 'stale']);
    expect(app.ctx.notices.list().map((n) => n.text)).toContain('2 accepted, 2 stale');
    // Each was its own step: one Undo takes back only the last (scene 3's heading).
    await undo();
    expect(state(app).doc).toContain('= They meet at last.');
    expect(state(app).doc).not.toContain('3 AM');
    void a;
    void d;
  });

  test('US-105-AC7: opening another script or creating one discards the suggestions; list_suggestions then returns none', async () => {
    const app = await openLate();
    await ok(app, 'suggest_beat', { title: 'Because of that' });
    expect(ids(app)).toHaveLength(1);
    app.platform.fs.putScript('/w/other.fountain', 'INT. OTHER - DAY\n\nNothing.\n');
    await act(async () => filesFor(app.ctx).openPath('/w/other.fountain'));
    await settle();
    expect(ids(app)).toEqual([]);
    expect((await ok<{ suggestions: unknown[] }>(app, 'list_suggestions')).suggestions).toEqual([]);

    await ok(app, 'suggest_beat', { title: 'Another' });
    expect(ids(app)).toHaveLength(1);
    app.platform.dialog.answers.push('/w/new.fountain');
    await act(async () => filesFor(app.ctx).newScript('free'));
    await settle();
    expect(filesFor(app.ctx).state().path).toBe('/w/new.fountain');
    expect(ids(app)).toEqual([]);
    expect(code(await call(app, 'list_suggestions'))).toBe('ok');
  });
});

const code = (o: Awaited<ReturnType<typeof call>>) => ('error' in o ? o.error.code : 'ok');
