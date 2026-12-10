// @vitest-environment jsdom
// US-051: add, name, describe, reorder, and delete beats.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance } from '../files/support';
import { cardHeadings, click, commit, derived, late, model, openOutline, outline, PATH, row, rowTitle, rows } from './support';

afterEach(cleanup);

const button = (name: string) => within(outline()).getByRole('button', { name });
const saved = async (app: Awaited<ReturnType<typeof openOutline>>) => {
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  return app.platform.fs.textOf(PATH)!;
};
const SPINE = ['Once upon a time', 'Every day', 'Until one day', 'Because of that', 'Because of that', 'Until finally', 'And ever since then'];

test('US-051-AC1: a new beat can be inserted at any position and is saved as a level-2 section', async () => {
  const app = await openOutline();
  await click(button('Add beat above beat 3'));
  expect(rows().map(rowTitle)).toEqual([...SPINE.slice(0, 2), 'New beat', ...SPINE.slice(2)]);
  // Beat 2's scenes (none) and beat 3's scenes stay where they were.
  expect(rows().map(cardHeadings).map((c) => c.length)).toEqual([1, 0, 0, 2, 1, 1, 1, 0]);
  await click(button('Add beat above beat 1'));
  await click(button('Add beat at the end'));
  expect(rows().map(rowTitle)).toEqual(['New beat', ...SPINE.slice(0, 2), 'New beat', ...SPINE.slice(2), 'New beat']);
  const text = await saved(app);
  expect(text).toContain('\n## Every day\n\n= She works the night shift and rewrites instead of finishing.\n\n## New beat\n\n## Until one day\n');
  expect(text.startsWith(late.slice(0, late.indexOf('## Once upon a time')) + '## New beat\n\n## Once upon a time\n')).toBe(true);
  expect(text).toContain('\n## And ever since then\n\n## New beat\n');
  expect(derived(text).beats.map((b) => b.title)).toEqual(['New beat', ...SPINE.slice(0, 2), 'New beat', ...SPINE.slice(2), 'New beat']);
});

test('US-051-AC2: renaming or describing a beat updates the file within the autosave window', async () => {
  const app = await openOutline();
  await commit(within(row('Beat 2')).getByRole('textbox', { name: 'Beat 2 title' }), 'Every single night');
  await commit(within(row('Beat 7')).getByRole('textbox', { name: 'Beat 7 description' }), 'They open a launderette.');
  const text = await saved(app);
  expect(text).toContain('\n## Every single night\n\n= She works the night shift and rewrites instead of finishing.\n\n## Until one day');
  expect(text).not.toContain('## Every day');
  expect(text).toContain('\n## And ever since then\n\n= They open a launderette.\n');
  expect(derived(text).beats[6]!.description).toBe('They open a launderette.');
});

test('US-051-AC3: reordering a beat moves the beat and all its scenes in the script', async () => {
  const app = await openOutline();
  const before = derived(late);
  await click(button('Move beat 3 up'));
  expect(rows().map(rowTitle)).toEqual([SPINE[0], SPINE[2], SPINE[1], ...SPINE.slice(3)]);
  expect(cardHeadings(row('Beat 2'))).toEqual(['EXT. LAUNDROMAT - CONTINUOUS', 'INT. NIGHT BUS - LATER']);
  await click(button('Move beat 4 down'));
  const text = await saved(app);
  const after = derived(text);
  expect(after.beats.map((b) => b.title)).toEqual([SPINE[0], SPINE[2], SPINE[1], SPINE[4], SPINE[3], ...SPINE.slice(5)]);
  expect(after.beats.map((b) => b.sceneIds.length)).toEqual([1, 2, 0, 1, 1, 1, 0]);
  // Every scene went with its beat, whole: each beat's scenes have the same headings and summaries.
  const scenesOf = (d: ReturnType<typeof derived>, title: string, n = 0) => {
    const b = d.beats.filter((x) => x.title === title)[n]!;
    return b.sceneIds.map((id) => d.scenes.find((s) => s.id === id)!).map((s) => [s.heading, s.summary]);
  };
  expect(scenesOf(after, 'Until one day')).toEqual(scenesOf(before, 'Until one day'));
  expect(scenesOf(after, 'Because of that', 0)).toEqual(scenesOf(before, 'Because of that', 1));
  expect(scenesOf(after, 'Because of that', 1)).toEqual(scenesOf(before, 'Because of that', 0));
  // The scene bodies moved with them.
  const bus = text.indexOf('INT. NIGHT BUS - LATER');
  expect(text.indexOf('## Until one day')).toBeLessThan(text.indexOf('EXT. LAUNDROMAT - CONTINUOUS'));
  expect(text.indexOf('Laundry.')).toBeGreaterThan(bus);
  expect(text.indexOf('Laundry.')).toBeLessThan(text.indexOf('## Every day'));
});

test('US-051-AC4: deleting a beat with scenes keeps the scenes; they belong to the beat above, or are Unassigned if none', async () => {
  const app = await openOutline();
  await click(button('Delete beat 3'));
  expect(rows().map(rowTitle)).toEqual([SPINE[0], SPINE[1], ...SPINE.slice(3)]);
  expect(cardHeadings(row('Beat 2'))).toEqual(['EXT. LAUNDROMAT - CONTINUOUS', 'INT. NIGHT BUS - LATER']);
  await click(button('Delete beat 1'));
  expect(rows().map(rowTitle)[0]).toBe('Unassigned');
  expect(cardHeadings(row('Unassigned'))).toEqual(['INT. LAUNDROMAT - NIGHT']);
  const text = await saved(app);
  expect(text).not.toContain('## Until one day');
  expect(text).not.toContain('## Once upon a time');
  expect(derived(text).scenes.map((s) => s.heading)).toEqual(derived(late).scenes.map((s) => s.heading));
  expect(model().blocks.filter((b) => b.kind === 'element').length).toBe(derived(late).doc.blocks.filter((b) => b.kind === 'element').length);
});

test('US-051-AC5: deleting asks for no confirmation and is reversible with undo', async () => {
  const app = await openOutline();
  const ids = model().blocks.map((b) => b.id);
  await click(button('Delete beat 3'));
  // Gone at once: nothing asked.
  expect(document.querySelector('dialog, [role="dialog"], [role="alertdialog"], [aria-modal]')).toBeNull();
  expect(rows().map(rowTitle)).not.toContain('Until one day');
  expect(await saved(app)).not.toContain('## Until one day');
  await act(async () => void fireEvent.keyDown(outline(), { key: 'z', ctrlKey: true }));
  expect(rows().map(rowTitle)).toEqual(SPINE);
  expect(model().blocks.map((b) => b.id)).toEqual(ids);
  expect(await saved(app)).toBe(late);
  expect(screen.queryByRole('dialog')).toBeNull();
});
