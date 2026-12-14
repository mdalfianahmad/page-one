// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { beats, scenes } from '../../../src/core/derive';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { fixtureText } from '../../support/fixtures';
import { cursorLine, editor, lineIndex, openScript, placeAtEnd, typeChars } from '../autocomplete/support';

afterEach(cleanup);

const late = fixtureText('late-shift.fountain');
/** The expected values, from the file itself through src/core/derive (US-096). */
function expected() {
  const d = read(late);
  if (isEncodingError(d)) throw new Error('fixture');
  const l = layout(d as Doc, { paper: 'letter' });
  return { scenes: scenes(d as Doc, l), beats: beats(d as Doc, l) };
}

const nav = () => screen.getByRole('complementary', { name: 'Scenes' });
const groups = () =>
  [...nav().querySelectorAll<HTMLElement>('[data-beat]')].map((g) => ({
    title: g.querySelector('.nav-beat-title')?.textContent ?? '',
    scenes: [...g.querySelectorAll<HTMLElement>('[data-scene]')].map((s) => ({
      number: s.querySelector('.nav-number')?.textContent,
      heading: s.querySelector('.nav-heading')?.textContent,
      page: s.querySelector('.nav-page')?.textContent,
    })),
    empty: within(g).queryByText('No scenes') !== null,
  }));
const sceneButton = (heading: string, n = 0) => within(nav()).getAllByRole('button', { name: new RegExp(heading.replace(/[.]/g, '\\.')) })[n]!;
const highlighted = () => [...nav().querySelectorAll('[aria-current="true"] .nav-heading')].map((e) => e.textContent);

test('US-031-AC1: late-shift shows 6 scenes grouped under their beats, each with its page number; empty beats say "No scenes"', async () => {
  await openScript(late);
  const want = expected();
  const g = groups();
  // Owner decision (UI): each group heading reads "Beat: <title>", the title as written.
  expect(g.map((x) => x.title)).toEqual(want.beats.map((b) => `Beat: ${b.title}`));
  expect(g[0]!.title).toBe('Beat: Once upon a time');
  expect(g.map((x) => x.scenes.length)).toEqual([1, 0, 2, 1, 1, 1, 0]);
  expect(g.map((x) => x.empty)).toEqual([false, true, false, false, false, false, true]);
  const shown = g.flatMap((x) => x.scenes);
  expect(shown).toHaveLength(6);
  expect(shown).toEqual(want.scenes.map((s) => ({ number: String(s.number), heading: s.heading, page: String(s.page) })));
});

test('US-031-AC1: the list follows the script as it changes', async () => {
  await openScript(late);
  placeAtEnd(lineIndex('He drops the bag. It clinks.'));
  const { press } = await import('../autocomplete/support');
  await press('Enter');
  await press('Enter'); // an empty Action line becomes a Scene Heading
  await typeChars('INT. VAN - NIGHT');
  const g = groups();
  expect(g[0]!.scenes.map((s) => s.heading)).toEqual(['INT. LAUNDROMAT - NIGHT', 'INT. VAN - NIGHT']);
  expect(g.flatMap((x) => x.scenes).map((s) => s.number)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
});

test('US-031-AC2: clicking a scene puts the cursor at its heading and scrolls the script to it', async () => {
  await openScript(late);
  placeAtEnd(0);
  const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
  await act(async () => fireEvent.click(sceneButton('INT. PRODUCTION OFFICE - DAY')));
  const at = cursorLine();
  expect(at).toMatchObject({ type: 'scene_heading', text: 'INT. PRODUCTION OFFICE - DAY', offset: 0 });
  expect(document.activeElement).toBe(editor().view.dom);
  const heading = editor().view.nodeDOM(editor().view.state.selection.$head.before(1));
  expect(scrolled.mock.contexts).toContain(heading);
  scrolled.mockRestore();
});

const moveTo = (index: number) => act(async () => placeAtEnd(index));

test('US-031-AC3: the scene containing the cursor is highlighted', async () => {
  await openScript(late);
  await moveTo(lineIndex('INT. NIGHT BUS - LATER') + 1);
  expect(highlighted()).toEqual(['INT. NIGHT BUS - LATER']);
  await moveTo(lineIndex('EXT. ROOFTOP CARPARK - DUSK'));
  expect(highlighted()).toEqual(['EXT. ROOFTOP CARPARK - DUSK']);
  await moveTo(lineIndex('INT. LAUNDROMAT - NIGHT', lineIndex('EXT. ROOFTOP CARPARK - DUSK')) + 2);
  // The second LAUNDROMAT scene (scene 6), not the first one with the same heading.
  const current = nav().querySelector('[aria-current="true"] .nav-number')?.textContent;
  expect(current).toBe('6');
});

const beatToggle = (title: string) => within(nav()).getByRole('button', { name: `Beat: ${title}` });
const group = (title: string) => [...nav().querySelectorAll<HTMLElement>('[data-beat]')].find((g) => g.querySelector('.nav-beat-title')?.textContent === `Beat: ${title}`)!;
const summaryOf = (heading: string) => sceneButton(heading).querySelector('.nav-summary');

test('US-031-AC5: a beat collapses to its title and how many scenes it holds, and expands again', async () => {
  await openScript(late);
  const toggle = beatToggle('Until one day');
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  await act(async () => fireEvent.click(toggle));
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(group('Until one day').querySelectorAll('[data-scene]')).toHaveLength(0);
  expect(group('Until one day').textContent).toContain('2 scenes');
  // Other beats are untouched.
  expect(group('Once upon a time').querySelectorAll('[data-scene]')).toHaveLength(1);
  await act(async () => fireEvent.click(toggle));
  expect(group('Until one day').querySelectorAll('[data-scene]')).toHaveLength(2);
  expect(group('Until one day').textContent).not.toContain('2 scenes');
  // An empty beat collapses too and says so.
  await act(async () => fireEvent.click(beatToggle('Every day')));
  expect(group('Every day').textContent).toContain('No scenes');
});

test('US-031-AC6: a scene collapses to its heading line, hiding its summary, and expands again', async () => {
  await openScript(late);
  const n = expected().scenes.find((s) => s.heading === 'EXT. LAUNDROMAT - CONTINUOUS')!.number;
  expect(summaryOf('EXT. LAUNDROMAT - CONTINUOUS')?.textContent).toMatch(/forty minutes/);
  const toggle = within(nav()).getByRole('button', { name: `Summary of scene ${n}` });
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  await act(async () => fireEvent.click(toggle));
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(summaryOf('EXT. LAUNDROMAT - CONTINUOUS')).toBeNull();
  expect(sceneButton('EXT. LAUNDROMAT - CONTINUOUS').querySelector('.nav-heading')?.textContent).toBe('EXT. LAUNDROMAT - CONTINUOUS');
  // Collapsing a summary never moves the cursor or selects the scene.
  expect(summaryOf('INT. LAUNDROMAT - NIGHT')).not.toBeNull();
  await act(async () => fireEvent.click(toggle));
  expect(summaryOf('EXT. LAUNDROMAT - CONTINUOUS')?.textContent).toMatch(/forty minutes/);
});

test('US-031-AC7: Collapse all folds every beat and scene, Expand all opens them; a collapsed beat holding the cursor is highlighted', async () => {
  await openScript(late);
  await act(async () => fireEvent.click(within(nav()).getByRole('button', { name: 'Collapse all' })));
  expect(nav().querySelectorAll('[data-scene]')).toHaveLength(0);
  expect([...nav().querySelectorAll('.nav-beat-toggle')].every((b) => b.getAttribute('aria-expanded') === 'false')).toBe(true);
  await moveTo(lineIndex('INT. NIGHT BUS - LATER') + 1);
  expect(group('Until one day').querySelector('.nav-beat-toggle')?.getAttribute('data-current')).toBe('true');
  expect(group('Once upon a time').querySelector('.nav-beat-toggle')?.getAttribute('data-current')).toBeNull();
  await act(async () => fireEvent.click(within(nav()).getByRole('button', { name: 'Expand all' })));
  expect(nav().querySelectorAll('[data-scene]')).toHaveLength(6);
  expect(nav().querySelectorAll('.nav-summary')).toHaveLength(6);
  expect(highlighted()).toEqual(['INT. NIGHT BUS - LATER']);
});

test('US-031-AC7: folding lasts while the script is open and is not saved; another script opens fully expanded', async () => {
  const app = await openScript(late);
  await act(async () => fireEvent.click(beatToggle('Until one day')));
  await moveTo(lineIndex('He drops the bag. It clinks.'));
  expect(group('Until one day').querySelectorAll('[data-scene]')).toHaveLength(0);
  (app.ctx.platform.fs as unknown as { putScript(p: string, t: string): void }).putScript('/w/Other.fountain', late);
  const { filesFor } = await import('../../../src/features/files/controller');
  await act(async () => filesFor(app.ctx).openPath('/w/Other.fountain'));
  const { settle } = await import('../autocomplete/support');
  await settle();
  expect(group('Until one day').querySelectorAll('[data-scene]')).toHaveLength(2);
});

test('US-031-AC7: folding survives a trip to the Outline and back', async () => {
  await openScript(late);
  await act(async () => fireEvent.click(beatToggle('Until one day')));
  const n = expected().scenes.find((s) => s.heading === 'INT. LAUNDROMAT - NIGHT')!.number;
  await act(async () => fireEvent.click(within(nav()).getByRole('button', { name: `Summary of scene ${n}` })));
  const { showView } = await import('../../../src/app/showView');
  await act(async () => showView('outline'));
  expect(screen.queryByRole('complementary', { name: 'Scenes' })).toBeNull();
  await act(async () => showView('script'));
  expect(group('Until one day').querySelectorAll('[data-scene]')).toHaveLength(0);
  expect(summaryOf('INT. LAUNDROMAT - NIGHT')).toBeNull();
});

test('US-031-AC7: a folded Unassigned group does not carry over to the next script', async () => {
  const loose = 'INT. KITCHEN - DAY\n\nTea.\n\n## First beat\n\nEXT. GARDEN - DAY\n\nRain.\n';
  const app = await openScript(loose, '/w/Loose.fountain');
  const unassigned = within(nav()).getByRole('button', { name: 'Unassigned' });
  await act(async () => fireEvent.click(unassigned));
  expect(unassigned.getAttribute('aria-expanded')).toBe('false');
  (app.ctx.platform.fs as unknown as { putScript(p: string, t: string): void }).putScript('/w/Loose2.fountain', loose);
  const { filesFor } = await import('../../../src/features/files/controller');
  await act(async () => filesFor(app.ctx).openPath('/w/Loose2.fountain'));
  const { settle } = await import('../autocomplete/support');
  await settle();
  expect(within(nav()).getByRole('button', { name: 'Unassigned' }).getAttribute('aria-expanded')).toBe('true');
});

test('US-031-AC7: with no beats, Collapse all still folds every summary; the label follows beats and summaries', async () => {
  await openScript('INT. KITCHEN - DAY\n\n= Tea goes cold.\n\nTea.\n\nEXT. GARDEN - DAY\n\n= It rains.\n\nRain.\n', '/w/NoBeats.fountain');
  expect(nav().querySelectorAll('.nav-summary')).toHaveLength(2);
  await act(async () => fireEvent.click(within(nav()).getByRole('button', { name: 'Collapse all' })));
  expect(nav().querySelectorAll('.nav-summary')).toHaveLength(0);
  await act(async () => fireEvent.click(within(nav()).getByRole('button', { name: 'Summary of scene 1' })));
  expect(within(nav()).getByRole('button', { name: 'Collapse all' })).toBeTruthy();
});
