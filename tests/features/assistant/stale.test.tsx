// @vitest-environment jsdom
// US-106: a suggestion made against older text is held back.
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { applySuggestion, suggestionsFor } from '../../../src/features/assistant';
import { undoScript } from '../../../src/features/editor';
import { advance, editor, ok, openLate, settle, state, LATE } from './support';

type App = Awaited<ReturnType<typeof openLate>>;
const store = (app: App) => suggestionsFor(app.ctx);
const statuses = (app: App) => store(app).items().map((i) => i.status);

async function suggestHeading(app: App, n: number, heading: string) {
  const s = await ok<{ id: string; hash: string }>(app, 'read_scene', { number: n });
  return (await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: s.id, baseHash: s.hash, heading })).suggestionId;
}

/** Position just inside the line with this block id. */
function inside(id: string): number {
  let pos = -1;
  editor().view.state.doc.forEach((n, off) => {
    if (pos < 0 && n.attrs.id === id) pos = off + 1;
  });
  return pos;
}

const typeAt = async (pos: number, text: string) =>
  act(async () => {
    const v = editor().view;
    v.dispatch(v.state.tr.insertText(text, pos));
  });

describe('US-106 stale suggestions', () => {
  test('US-106-AC1: stale while the anchor text differs or is gone, recomputed on typing, undo, and outside changes; pending again when restored', async () => {
    const app = await openLate();
    const sceneId = (await ok<{ id: string }>(app, 'read_scene', { number: 1 })).id;
    await suggestHeading(app, 1, 'INT. LAUNDROMAT - 2 AM');
    let notified = 0;
    store(app).subscribe(() => notified++);
    expect(statuses(app)).toEqual(['pending']);

    // Typing in the scene.
    await typeAt(inside(sceneId), 'X');
    expect(statuses(app)).toEqual(['stale']);
    expect(notified).toBeGreaterThan(0);
    // Undo restores the anchor text: pending again.
    const n = notified;
    await act(async () => {
      const v = editor().view;
      undoScript(v.state, v.dispatch);
    });
    expect(statuses(app)).toEqual(['pending']);
    expect(notified).toBeGreaterThan(n);

    // An outside change to the scene.
    await act(async () => app.platform.fs.outsideWrite(app.path, LATE.replace('Rows of machines hum.', 'Rows of machines are silent.')));
    await settle();
    await advance(app.platform, 150);
    await advance(app.platform, 50);
    expect(state(app).doc).toContain('Rows of machines are silent.');
    expect(statuses(app)).toEqual(['stale']);

    // A pending suggestion whose anchor is deleted.
    const app2 = await openLate();
    const id2 = (await ok<{ id: string }>(app2, 'read_scene', { number: 2 })).id;
    await suggestHeading(app2, 2, 'EXT. CAR PARK - NIGHT');
    expect(statuses(app2)).toEqual(['pending']);
    await act(async () => {
      const v = editor().view;
      const at = inside(id2) - 1;
      v.dispatch(v.state.tr.delete(at, at + v.state.doc.nodeAt(at)!.nodeSize));
    });
    expect(statuses(app2)).toEqual(['stale']);
    expect(applySuggestion(editor().model(), store(app2).items()[0]!.suggestion)).toBeNull();
  });

  test('US-106-AC2: a stale item reports stale; accept returns stale and changes nothing; reject works', async () => {
    const app = await openLate();
    const sceneId = (await ok<{ id: string }>(app, 'read_scene', { number: 3 })).id;
    const id = await suggestHeading(app, 3, 'INT. NIGHT BUS - 3 AM');
    await typeAt(inside(sceneId), 'Y');
    expect(store(app).items()[0]).toMatchObject({ status: 'stale' });
    const before = state(app);
    let r: string | undefined;
    await act(async () => void (r = store(app).accept(id)));
    expect(r).toBe('stale');
    expect(state(app)).toEqual(before);
    expect(store(app).items()).toHaveLength(1);
    await act(async () => store(app).reject(id));
    expect(store(app).items()).toHaveLength(0);
    expect(state(app)).toEqual(before);
  });

  test('US-106-AC3: Accept checks the anchor at the moment of applying; a mismatch applies nothing even before any re-render', async () => {
    const app = await openLate();
    const sceneId = (await ok<{ id: string }>(app, 'read_scene', { number: 2 })).id;
    const id = await suggestHeading(app, 2, 'EXT. CAR PARK - NIGHT');
    expect(statuses(app)).toEqual(['pending']); // what a panel would last have shown
    let r: string | undefined;
    let before: ReturnType<typeof state> | undefined;
    await act(async () => {
      // The change and the Accept in one go: nothing reads the store in between.
      const v = editor().view;
      v.dispatch(v.state.tr.insertText('Z', inside(sceneId)));
      before = state(app);
      r = store(app).accept(id);
    });
    expect(r).toBe('stale');
    expect(state(app)).toEqual(before);
    expect(state(app).doc).not.toContain('CAR PARK');
  });
});
