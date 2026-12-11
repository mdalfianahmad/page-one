import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { beats, emptyBeatCount, formatEighths, scenes, wordCount } from '../../../src/core/derive';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import {
  act,
  action,
  beat,
  character,
  dialog,
  doc,
  heading,
  isEncodingError,
  parenthetical,
  raw,
  shot,
  textElement,
  transition,
} from '../../../src/core/model';
import type { Doc } from '../../../src/core/model';

const lines = (n: number, prefix = 'Line'): string => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}.`).join('\n');

function lateShift(): Doc {
  const d = read(readFileSync(new URL('../../../fixtures/late-shift.fountain', import.meta.url), 'utf8'));
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
}

const letter = (d: Doc) => layout(d, { paper: 'letter' });

describe('US-096 derived story data', () => {
  test('US-096-AC1: a scene starts at each Scene Heading with text, ends before the next heading, beat, or act, numbered from 1', () => {
    const before = action('Cold open, before any scene.');
    const a = heading('INT. A - DAY');
    const aBody = action('In A.');
    const b1 = beat('Turn');
    const orphan = action('After a beat, no heading: in no scene.');
    const b = heading('INT. B - DAY');
    const bBody = character('MAYA');
    const bDialog = dialog('Hi.');
    const a1 = act('ACT TWO');
    const c = heading('EXT. C - NIGHT');
    const empty = heading('');
    const afterEmpty = action('After an empty heading.');
    const d = doc(before, a, aBody, b1, orphan, b, bBody, bDialog, a1, c, empty, afterEmpty);
    const result = scenes(d, letter(d));
    expect(result.map((s) => [s.number, s.heading, s.blockIds])).toEqual([
      [1, 'INT. A - DAY', [a.id, aBody.id]],
      [2, 'INT. B - DAY', [b.id, bBody.id, bDialog.id]],
      [3, 'EXT. C - NIGHT', [c.id]],
    ]);
    expect(result.map((s) => s.id)).toEqual([a.id, b.id, c.id]);

    const ls = lateShift();
    const lsScenes = scenes(ls, letter(ls));
    expect(lsScenes).toHaveLength(6);
    expect(lsScenes.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lsScenes.map((s) => s.heading)).toEqual([
      'INT. LAUNDROMAT - NIGHT',
      'EXT. LAUNDROMAT - CONTINUOUS',
      'INT. NIGHT BUS - LATER',
      'INT. PRODUCTION OFFICE - DAY',
      'EXT. ROOFTOP CARPARK - DUSK',
      'INT. LAUNDROMAT - NIGHT',
    ]);
    expect(lsScenes[0]!.summary).toBe('Maya waits with the pages. Dev turns up late and soaked, carrying a bag that clinks.');
    expect(lsScenes[0]!.storyline).toBe('The bag');
    expect(lsScenes[2]!.summary).toBe('');
    expect(lsScenes[2]!.storyline).toBeNull();
  });

  test('US-096-AC2: a scene belongs to the nearest beat above it, or is Unassigned; late-shift has 1, 0, 2, 1, 1, 1, 0 scenes per beat', () => {
    const s0 = heading('INT. BEFORE ANY BEAT - DAY');
    const first = beat('First');
    const s1 = heading('INT. ONE - DAY');
    const s2 = heading('INT. TWO - DAY');
    const second = beat('Second');
    const d = doc(s0, first, s1, s2, second);
    const lay = letter(d);
    expect(scenes(d, lay).map((s) => s.beatId)).toEqual([null, first.id, first.id]);
    expect(beats(d, lay).map((b) => [b.number, b.title, b.sceneIds])).toEqual([
      [1, 'First', [s1.id, s2.id]],
      [2, 'Second', []],
    ]);

    const ls = lateShift();
    const lsBeats = beats(ls, letter(ls));
    expect(lsBeats.map((b) => b.sceneIds.length)).toEqual([1, 0, 2, 1, 1, 1, 0]);
    expect(lsBeats[0]!.title).toBe('Once upon a time');
    expect(lsBeats[0]!.description).toBe('Maya has rewritten page one of her script forty times.');
    const lsScenes = scenes(ls, letter(ls));
    expect(lsScenes.every((s) => s.beatId !== null)).toBe(true);
    expect(lsBeats.flatMap((b) => b.sceneIds)).toEqual(lsScenes.map((s) => s.id));
  });

  test('US-096-AC3: length is body lines incl. blank lines over lines per page, in eighths, nearest, min 1; beat length sums; display 1 4/8 and 6/8', () => {
    // Letter: 52 lines. A: heading + blank + 24 action lines = 26 lines = 4/8.
    // B: blank + heading = 2 lines = 0.3 eighths, so the minimum of 1.
    // C: blank + heading + blank + 76 action lines = 79 lines, split over pages 1 to 3 = 12.15 eighths = 12.
    const top = beat('Top');
    const a = heading('INT. A - DAY');
    const b = heading('INT. B - DAY');
    const c = heading('INT. C - DAY');
    const d = doc(top, a, action(lines(24)), b, beat('Next'), c, action(lines(76)));
    const lay = letter(d);
    expect(lay.pages.length).toBe(3);
    const result = scenes(d, lay);
    expect(result.map((s) => s.eighths)).toEqual([4, 1, 12]);
    expect(beats(d, lay).map((x) => x.eighths)).toEqual([5, 12]);
    expect(result.map((s) => formatEighths(s.eighths))).toEqual(['4/8', '1/8', '1 4/8']);
    expect(formatEighths(6)).toBe('6/8');
    expect(formatEighths(12)).toBe('1 4/8');
    expect(formatEighths(16)).toBe('2');
    expect(formatEighths(17)).toBe('2 1/8');

    // A4: 56 lines. A's 26 lines are 3.71 eighths = 4; C's 79 lines are 11.29 = 11.
    const a4 = { ...d, paper: 'a4' as const };
    expect(scenes(a4, layout(a4, { paper: 'a4' })).map((s) => s.eighths)).toEqual([4, 1, 11]);

    // Speech split across a page: the (MORE) and (CONT'D) lines count toward the scene.
    const speechScene = heading('INT. TALK - DAY');
    const split = doc(heading('INT. FILL - DAY'), action(lines(42)), speechScene, character('MAYA'), dialog(lines(6, 'Word')));
    const splitLay = letter(split);
    const contd = splitLay.pages.flatMap((p) => p.lines).filter((l) => l.kind === 'more' || l.kind === 'contd');
    expect(contd).toHaveLength(2);
    // blank + heading + blank + character + 6 dialog + MORE + CONT'D = 12 lines = 1.85 eighths = 2.
    expect(scenes(split, splitLay).map((s) => s.eighths)).toEqual([7, 2]);

    // Every body line of late-shift belongs to exactly one scene or to nothing (no double counting).
    const ls = lateShift();
    const lsLay = letter(ls);
    const total = lsLay.pages.reduce((n, p) => n + p.lines.length, 0);
    const sum = scenes(ls, lsLay).reduce((n, s) => n + s.eighths, 0);
    expect(Math.abs(sum - (total / 52) * 8)).toBeLessThanOrEqual(6 * 0.5);
    expect(beats(ls, lsLay).reduce((n, x) => n + x.eighths, 0)).toBe(sum);
  });

  test('US-096-AC4: beat status is No scenes, Done (scene and done flag), otherwise In progress', () => {
    const doneWithScene = beat('Done with a scene', { done: true });
    const doneEmpty = beat('Done but empty', { done: true });
    const open = beat('Open');
    const empty = beat('Empty');
    const d = doc(doneWithScene, heading('INT. A - DAY'), doneEmpty, open, heading('INT. B - DAY'), empty);
    expect(beats(d, letter(d)).map((x) => x.status)).toEqual(['done', 'no_scenes', 'in_progress', 'no_scenes']);

    const ls = lateShift();
    expect(beats(ls, letter(ls)).map((x) => x.status)).toEqual([
      'done',
      'no_scenes',
      'in_progress',
      'in_progress',
      'in_progress',
      'in_progress',
      'no_scenes',
    ]);
  });

  test('US-096-AC5: the empty-beat count reads "<n> of <m> beats have no scenes yet"', () => {
    expect(emptyBeatCount(lateShift())).toEqual({ empty: 2, total: 7, label: '2 of 7 beats have no scenes yet' });
    expect(emptyBeatCount(doc(beat('One'), heading('INT. A - DAY'), beat('Two'), beat('Three')))).toEqual({
      empty: 2,
      total: 3,
      label: '2 of 3 beats have no scenes yet',
    });
  });

  test('US-096-AC5: with no beats the count reads "No beats yet"; with one beat it is singular', () => {
    expect(emptyBeatCount(doc(heading('INT. A - DAY')))).toEqual({ empty: 0, total: 0, label: 'No beats yet' });
    expect(emptyBeatCount(doc())).toEqual({ empty: 0, total: 0, label: 'No beats yet' });
    expect(emptyBeatCount(doc(beat('One'))).label).toBe('1 of 1 beat has no scenes yet');
    expect(emptyBeatCount(doc(beat('One'), heading('INT. A - DAY'))).label).toBe('0 of 1 beat has no scenes yet');
    // Two or more beats keep the criterion's wording exactly.
    expect(emptyBeatCount(doc(beat('One'), beat('Two'))).label).toBe('2 of 2 beats have no scenes yet');
    expect(emptyBeatCount(doc(beat('One'), heading('INT. A - DAY'), beat('Two'))).label).toBe('1 of 2 beats have no scenes yet');
  });

  test("US-096-AC6: a scene's page is the page holding its heading line", () => {
    const second = heading('INT. SECOND - DAY');
    const third = heading('INT. THIRD - DAY');
    const d = doc(heading('INT. FIRST - DAY'), action(lines(30)), second, action(lines(60)), third, action('End.'));
    const lay = letter(d);
    const headingPage = (id: string) => lay.pages.find((p) => p.lines.some((l) => l.blockId === id))!.number;
    expect(headingPage(second.id)).toBe(1);
    expect(headingPage(third.id)).toBe(2);
    expect(scenes(d, lay).map((s) => s.page)).toEqual([1, 1, 2]);

    // A heading at a page bottom moves with its scene to the next page.
    const moved = heading('INT. MOVED - DAY');
    const m = doc(heading('INT. FILL - DAY'), action(lines(48)), moved, action(lines(3)));
    const mLay = letter(m);
    expect(mLay.pages[1]!.lines[0]!.blockId).toBe(moved.id);
    expect(scenes(m, mLay).map((s) => s.page)).toEqual([1, 2]);

    const ls = lateShift();
    const lsLay = letter(ls);
    for (const s of scenes(ls, lsLay)) {
      expect(lsLay.pages[s.page - 1]!.lines.some((l) => l.blockId === s.id && l.kind === 'scene_heading')).toBe(true);
    }
  });

  test('US-096-AC7: word count counts whitespace-separated words in script elements only', () => {
    const d = doc(
      { titlePage: [{ key: 'Title', value: 'Many Title Words Here' }], scratchpad: 'lots of scratch words' },
      act('ACT ONE'),
      beat('Setup beat', { description: 'description words do not count' }),
      heading('INT. ROOM - DAY', { summary: 'a summary that is not counted', storyline: 'Storyline name' }),
      action([{ text: 'Bold', bold: true }, { text: ' and plain  words' }]),
      character('MAYA'),
      parenthetical('(quietly)'),
      dialog('Hello  there\nfriend'),
      transition('CUT TO:'),
      shot('CLOSE ON X'),
      textElement('THE END'),
      raw('[[a note that is not counted]]', 'note'),
    );
    // 4 heading + 4 action + 1 + 1 + 3 dialog + 2 + 3 + 2 = 20.
    expect(wordCount(d)).toBe(20);
    expect(wordCount(doc())).toBe(0);
    const ls = lateShift();
    expect(wordCount(ls)).toBeGreaterThan(0);
    expect(wordCount({ ...ls, titlePage: [], scratchpad: '' })).toBe(wordCount(ls));
  });
});
