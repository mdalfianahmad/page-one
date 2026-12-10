// @vitest-environment jsdom
// US-059: optional act breaks.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { click, derived, late, model, openOutline, outline } from '../outline/support';
import { saved } from '../outline-moves/support';
import { actRows, actTitles, insertAct, newScript, sequence, toggle, turn } from './support';

const SPINE = ['Once upon a time', 'Every day', 'Until one day', 'Because of that', 'Because of that', 'Until finally', 'And ever since then'];

afterEach(cleanup);

test('US-059-AC1: act breaks are off for a new script, and the Outline shows no act headings', async () => {
  await newScript();
  expect(outline().querySelectorAll('.outline-row[data-beat]').length).toBe(7);
  expect(toggle().getAttribute('aria-pressed')).toBe('false');
  expect(toggle().textContent).toBe('Act breaks: Off');
  expect(actRows()).toEqual([]);
  expect(outline().querySelector('.act-insert')).toBeNull();
});

test('US-059-AC2: turning act breaks on allows inserting a named act break between any two beats, saved as a level-1 section', async () => {
  const app = await openOutline();
  await turn(true);
  expect(toggle().getAttribute('aria-pressed')).toBe('true');
  // Between any two beats: above beats 2 to 7.
  for (let n = 2; n <= 7; n++) expect(within(outline()).getByRole('button', { name: `Insert act break above beat ${n}` })).toBeTruthy();
  expect(within(outline()).queryByRole('button', { name: 'Insert act break above beat 1' })).toBeNull();
  await insertAct(4, 'The middle');
  await insertAct(2, 'Opening');
  expect(sequence()).toEqual([SPINE[0], '# Opening', SPINE[1], SPINE[2], '# The middle', ...SPINE.slice(3)]);
  const text = await saved(app);
  expect(text).toContain('[[beat: done]]\n\nINT. LAUNDROMAT - NIGHT');
  expect(text).toContain('CUT TO:\n\n# Opening\n\n## Every day\n');
  expect(text).toContain('Laundry.\n\n# The middle\n\n## Because of that\n');
  // Beats and scenes are as they were.
  expect(derived(text).beats.map((b) => b.sceneIds.length)).toEqual([1, 0, 2, 1, 1, 1, 0]);
  expect(text.split(/\n# (?:Opening|The middle)\n\n/).join('\n')).toBe(late);
});

test('US-059-AC3: removing an act break keeps every beat and scene', async () => {
  const app = await openOutline();
  await turn(true);
  await insertAct(4, 'The middle');
  await insertAct(6, 'The end');
  const ids = model().blocks.filter((b) => b.kind !== 'act').map((b) => b.id);
  await click(within(outline()).getByRole('button', { name: 'Remove act break The middle' }));
  expect(actTitles()).toEqual(['The end']);
  expect(sequence()).toEqual([...SPINE.slice(0, 5), '# The end', ...SPINE.slice(5)]);
  expect(model().blocks.filter((b) => b.kind !== 'act').map((b) => b.id)).toEqual(ids);
  await click(within(outline()).getByRole('button', { name: 'Remove act break The end' }));
  expect(actRows()).toEqual([]);
  // Every beat and scene is there, byte for byte.
  expect(await saved(app)).toBe(late);
});

const WITH_ACTS = late.replace('## Once upon a time', '# Act One\n\n## Once upon a time').replace('## Because of that', '# Act Two\n\n## Because of that');

test('US-059-AC4: a file containing level-1 sections opens with act breaks on', async () => {
  await openOutline(WITH_ACTS);
  expect(toggle().getAttribute('aria-pressed')).toBe('true');
  expect(toggle().textContent).toBe('Act breaks: On');
  expect(sequence()).toEqual(['# Act One', ...SPINE.slice(0, 3), '# Act Two', ...SPINE.slice(3)]);
  // While the script has acts they stay shown; once none are left they can be turned off.
  expect((toggle() as HTMLButtonElement).disabled).toBe(true);
  await click(within(outline()).getByRole('button', { name: 'Remove act break Act One' }));
  await click(within(outline()).getByRole('button', { name: 'Remove act break Act Two' }));
  expect((toggle() as HTMLButtonElement).disabled).toBe(false);
  await turn(false);
  expect(outline().querySelector('.act-insert')).toBeNull();
});

/** late-shift with an act break above each of the given beats (1-based). */
const actsAbove = (beats: number[]) => {
  let n = 0;
  return late.replace(/^## /gm, (m) => (beats.includes(++n) ? `# Part ${n}\n\n${m}` : m));
};

test('US-059-AC5: nothing in the app requires a script to have acts or assumes three', async () => {
  for (const above of [[], [1], [2, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7]]) {
    const text = actsAbove(above);
    const app = await openOutline(text);
    // Every beat and scene is shown, whatever the number of acts.
    expect(outline().querySelectorAll('.outline-row[data-beat]').length).toBe(7);
    expect(outline().querySelectorAll('.scene-card').length).toBe(6);
    expect(actRows().length).toBe(above.length);
    expect(toggle().getAttribute('aria-pressed')).toBe(above.length > 0 ? 'true' : 'false');
    expect(app.ctx.notices.list()).toEqual([]);
    // More can always be added: there is no limit.
    await turn(true);
    await insertAct(7, 'Coda');
    expect(actRows().length).toBe(above.length + 1);
    expect(await saved(app)).toBe(text.replace('## And ever since then', '# Coda\n\n## And ever since then'));
    cleanup();
  }
  // No source assumes a number of acts.
  const files = readdirSync(join(__dirname, '../../../src'), { recursive: true }) as string[];
  const offenders = files
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .filter((f) => /three[- ]act|act (?:i{1,3}|one|two|three)\b|acts?\.length\s*[=!<>]==?\s*3\b/i.test(readFileSync(join(__dirname, '../../../src', f), 'utf8')));
  expect(offenders).toEqual([]);
});
