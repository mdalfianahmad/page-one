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
