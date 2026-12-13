// @vitest-environment jsdom
// US-109: suggest_title_page, the six title page fields of US-060, as a suggestion or applied at once.
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { suggestionsFor } from '../../../src/features/assistant';
import { filesFor } from '../../../src/features/files/controller';
import type { AssistantRequest } from '../../../src/platform/types';
import { createFakePlatform } from '../../../src/platform/fake';
import { launch } from '../files/support';
import { advance, call, code, editor, ok, openLate, state } from './support';

type App = Awaited<ReturnType<typeof openLate>>;
const items = (app: App) => suggestionsFor(app.ctx).items();
const page = () => editor().model().titlePage;
const blocksText = () => JSON.stringify(editor().model().blocks);

async function refused(app: App, args: AssistantRequest['args'], expected: string) {
  const before = { ...state(app), count: items(app).length, page: JSON.stringify(page()) };
  expect([args, code(await call(app, 'suggest_title_page', args))]).toEqual([args, expected]);
  expect({ ...state(app), count: items(app).length, page: JSON.stringify(page()) }).toEqual(before);
}

describe('US-109 title page', () => {
  test('US-109-AC1: the six fields are optional, at least one; one line except contact; at most 500 characters; else invalid_input', async () => {
    const app = await openLate();
    await refused(app, {}, 'invalid_input');
    await refused(app, { note: 'just a note' }, 'invalid_input');
    await refused(app, { title: 'Two\nlines' }, 'invalid_input');
    await refused(app, { credit: 'Two\r\nlines' }, 'invalid_input');
    await refused(app, { author: 'x'.repeat(501) }, 'invalid_input');
    await refused(app, { contact: 'x'.repeat(501) }, 'invalid_input');
    await refused(app, { title: 'A', draft: '2' }, 'invalid_input');
    await refused(app, { title: 7 }, 'invalid_input');
    // Contact may hold several lines; an empty value is allowed (it clears the field).
    expect(await ok(app, 'suggest_title_page', { contact: 'Maya Example\nmaya@example.com' })).toEqual({ suggestionId: expect.any(String), status: 'pending' });
    expect(await ok(app, 'suggest_title_page', { copyright: '' })).toEqual({ suggestionId: expect.any(String), status: 'pending' });
  });

  test('US-109-AC2: off, a pending "Title page" suggestion with a field preview; Accept sets exactly those fields; the save writes them', async () => {
    const app = await openLate();
    const before = state(app);
    const blocks = blocksText();
    const { suggestionId } = await ok<{ suggestionId: string }>(app, 'suggest_title_page', {
      title: 'The Later Shift', author: 'Maya Example', copyright: '', note: 'A sharper title.',
    });
    expect(state(app)).toEqual(before);
    const [item] = items(app);
    expect(item!.status).toBe('pending');
    expect(item!.label).toBe('Title page');
    expect(item!.suggestion).toMatchObject({ kind: 'title_page', note: 'A sharper title.' });
    expect(item!.before).toBe('Title: The Late Shift\nAuthor: Test Author\nCopyright: 2026 Test Author');
    expect(item!.after).toBe('Title: The Later Shift\nAuthor: Maya Example\nCopyright: (empty)');
    expect((await ok<{ suggestions: { kind: string; sceneId: null; beatId: null }[] }>(app, 'list_suggestions')).suggestions).toEqual([
      expect.objectContaining({ kind: 'title_page', label: 'Title page', sceneId: null, beatId: null }),
    ]);

    let r: string | undefined;
    await act(async () => void (r = suggestionsFor(app.ctx).accept(suggestionId)));
    expect(r).toBe('accepted');
    expect(page().map((f) => [f.key, f.value])).toEqual([
      ['Title', 'The Later Shift'],
      ['Credit', 'Written by'],
      ['Author', 'Maya Example'],
      ['Source', 'Based on nothing'],
      ['Contact', expect.any(String)],
    ]);
    expect(blocksText()).toBe(blocks);
    expect(items(app)).toEqual([]);
    await advance(app.platform, SAVE_DEBOUNCE_MS);
    const file = app.platform.fs.textOf(app.path)!;
    expect(file).toMatch(/^Title: The Later Shift\nCredit: Written by\nAuthor: Maya Example\nSource: Based on nothing\nContact:/);
    expect(file).not.toContain('Copyright:');
  });

  test('US-109-AC3: on, the fields are set at once and the result is "applied"', async () => {
    const app = await openLate();
    await act(async () => app.ctx.settings.set('assistant.writeWithoutAsking', true));
    const blocks = blocksText();
    expect(await ok(app, 'suggest_title_page', { title: 'Night Bus', credit: 'Story by' })).toEqual({ suggestionId: expect.any(String), status: 'applied' });
    expect(items(app)).toEqual([]);
    expect(page().slice(0, 2)).toEqual([{ key: 'Title', value: 'Night Bus' }, { key: 'Credit', value: 'Story by' }]);
    expect(blocksText()).toBe(blocks);
    expect((await ok<{ title: string }>(app, 'get_script_summary')).title).toBe('Night Bus');
    await advance(app.platform, SAVE_DEBOUNCE_MS);
    expect(app.platform.fs.textOf(app.path)).toMatch(/^Title: Night Bus\nCredit: Story by\n/);
  });

  test('US-109-AC4: a title page suggestion is stale while the title page differs; Accept then applies nothing; undo history is untouched', async () => {
    const app = await openLate();
    const undoBefore = state(app).undo;
    const a = await ok<{ suggestionId: string }>(app, 'suggest_title_page', { title: 'First Idea' });
    // The title page changes (as an edit in the Title Page view would).
    await act(async () => void filesFor(app.ctx).setTitlePage([{ key: 'Title', value: 'Changed By Hand' }]));
    expect(items(app).map((i) => i.status)).toEqual(['stale']);
    let r: string | undefined;
    await act(async () => void (r = suggestionsFor(app.ctx).accept(a.suggestionId)));
    expect(r).toBe('stale');
    expect(page()).toEqual([{ key: 'Title', value: 'Changed By Hand' }]);
    // A fresh one applies; neither change is an undo step.
    const b = await ok<{ suggestionId: string }>(app, 'suggest_title_page', { title: 'Second Idea' });
    await act(async () => void suggestionsFor(app.ctx).accept(b.suggestionId));
    expect(page()).toEqual([{ key: 'Title', value: 'Second Idea' }]);
    expect(state(app).undo).toBe(undoBefore);
  });

  test('US-109-AC5: no script is no_script; read-only is read_only', async () => {
    const ro = await openLate({ text: new Uint8Array([...new TextEncoder().encode('Title: X\n\nINT. ROOM - DAY\n\n'), 0xff, 0x0a]) });
    const before = state(ro);
    expect(code(await call(ro, 'suggest_title_page', { title: 'T' }))).toBe('read_only');
    expect(filesFor(ro.ctx).setTitlePage([{ key: 'Title', value: 'T' }])).toBe(false);
    expect(state(ro)).toEqual(before);

    const platform = createFakePlatform();
    await platform.fs.appData.write('settings', 'settings.json', JSON.stringify({ 'assistant.enabled': true }));
    const none = await launch({ platform });
    expect(code(await call({ ...none, path: '' }, 'suggest_title_page', { title: 'T' }))).toBe('no_script');
    expect(filesFor(none.ctx).setTitlePage([{ key: 'Title', value: 'T' }])).toBe(false);
  });
});

describe('US-109 title page view', () => {
  test('US-109-AC6: with the Title Page view open, an applied or accepted title page edit shows at once, and typing keeps it', async () => {
    const { cleanup, fireEvent, screen, within } = await import('@testing-library/react');
    cleanup(); // only this test's window on screen
    const app = await openLate();
    await act(async () => fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'Title Page' })));
    await settleView();
    const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
    expect(input('Title').value).toBe('The Late Shift');

    await act(async () => app.ctx.settings.set('assistant.writeWithoutAsking', true));
    expect((await ok<{ status: string }>(app, 'suggest_title_page', { title: 'Night Bus' })).status).toBe('applied');
    await settleView();
    expect(input('Title').value).toBe('Night Bus');
    // The writer types in another field: the assistant's title stays.
    await act(async () => fireEvent.change(input('Author'), { target: { value: 'Maya Example' } }));
    await settleView();
    expect(input('Title').value).toBe('Night Bus');
    expect(page().find((f) => f.key === 'Title')!.value).toBe('Night Bus');

    // Accept of a waiting suggestion, too.
    await act(async () => app.ctx.settings.set('assistant.writeWithoutAsking', false));
    const { suggestionId } = await ok<{ suggestionId: string }>(app, 'suggest_title_page', { credit: 'Story by' });
    await act(async () => void suggestionsFor(app.ctx).accept(suggestionId));
    await settleView();
    expect(input('Byline').value).toBe('Story by');
    await act(async () => fireEvent.change(input('Title'), { target: { value: 'Night Bus 2' } }));
    await settleView();
    expect(page().map((f) => [f.key, f.value]).slice(0, 3)).toEqual([['Title', 'Night Bus 2'], ['Credit', 'Story by'], ['Author', 'Maya Example']]);
  });
});

async function settleView() {
  const { settle } = await import('./support');
  await settle();
}
