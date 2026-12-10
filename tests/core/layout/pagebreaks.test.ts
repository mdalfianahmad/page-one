import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { layout, pageNumberLabel, relayout } from '../../../src/core/layout';
import { action, character, dialog, doc, heading, parenthetical, shot, speech, textElement } from '../../../src/core/model';
import type { Block, Doc, LayoutPage, Paper } from '../../../src/core/model';
import { seededScript } from './golden';
import { view, words } from './helpers';

const LETTER = 52;
const A4 = 56;

/** One-line actions (and one two-line action when needed) filling exactly `n` lines from the top of page 1. */
function filler(n: number): Block[] {
  const out: Block[] = [];
  let used = 0;
  if (n % 2 === 0) {
    out.push(action(words(100)));
    used = 2;
  }
  while (used < n) {
    out.push(action(`Filler ${out.length + 1}.`));
    used += used === 0 ? 1 : 2;
  }
  return out;
}

/** A dialog of exactly `n` lines (35 columns each). */
const dialogLines = (n: number): string => Array.from({ length: n }, (_, i) => `Dialog line ${i + 1} here.`).join('\n');
const actionLines = (n: number): string => Array.from({ length: n }, (_, i) => `Action line ${i + 1}.`).join('\n');

const pagesOf = (d: Doc, paper: Paper = 'letter'): LayoutPage[] => layout(d, { paper }).pages;
const lastLine = (p: LayoutPage) => p.lines[p.lines.length - 1]!;

test('filler helper fills exactly the requested lines', () => {
  for (const n of [45, 46, 47, 48, 49, 50]) expect(pagesOf(doc(...filler(n)))[0]!.lines).toHaveLength(n);
});

describe('US-041-AC1: lines per page', () => {
  test('US-041-AC1: US Letter pages hold 52 body lines; A4 pages hold 56', () => {
    const d = doc(action(actionLines(300)));
    const letter = pagesOf(d, 'letter');
    const a4 = pagesOf(d, 'a4');
    expect(letter.map((p) => p.lines.length)).toEqual([52, 52, 52, 52, 52, 40]);
    expect(a4.map((p) => p.lines.length)).toEqual([56, 56, 56, 56, 56, 20]);
    expect(letter[1]!.lines[0]!.text).toBe('Action line 53.');
    expect(a4[1]!.lines[0]!.text).toBe('Action line 57.');
  });

  test('US-041-AC1: no page of a long builder-made script exceeds its paper, and full pages reach it', () => {
    const d = seededScript(80, 3);
    for (const [paper, cap] of [['letter', LETTER], ['a4', A4]] as const) {
      const pages = pagesOf(d, paper);
      expect(pages.length).toBeGreaterThan(20);
      expect(Math.max(...pages.map((p) => p.lines.length))).toBe(cap);
      for (const p of pages) {
        expect(p.lines.length).toBeLessThanOrEqual(cap);
        expect(p.lines[0]!.kind).not.toBe('blank');
        expect(lastLine(p).kind).not.toBe('blank');
      }
    }
    expect(pagesOf(d, 'a4').length).toBeLessThan(pagesOf(d, 'letter').length);
  });

  test('US-041-AC1: incremental re-layout from any block gives exactly the same pages as a full layout', () => {
    const blockArb = fc.oneof(
      fc.integer({ min: 1, max: 400 }).map((n) => [action(words(n))]),
      fc.integer({ min: 1, max: 300 }).map((n) => speech('MAYA', words(n))),
      fc.integer({ min: 1, max: 300 }).map((n) => speech('JO', '(beat)', words(n), '(then)', words(40))),
      fc.constant([heading('INT. NEW ROOM - DAY')]),
      fc.constant([shot('ANGLE ON THE DOOR')]),
      fc.constant([character('RUIZ')]),
      fc.constant([parenthetical('(sotto)')]),
      fc.integer({ min: 1, max: 200 }).map((n) => [dialog(words(n))]),
      fc.integer({ min: 1, max: 200 }).map((n) => [textElement(words(n))]),
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 30 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.nat(),
        fc.constantFrom('replace', 'insert', 'delete', 'none'),
        blockArb,
        fc.constantFrom<Paper>('letter', 'a4'),
        (scenes, seed, at, edit, added, paper) => {
          const before = seededScript(scenes, seed);
          const i = at % before.blocks.length;
          const blocks = [...before.blocks];
          if (edit === 'replace') blocks.splice(i, 1, ...added);
          else if (edit === 'insert') blocks.splice(i, 0, ...added);
          else if (edit === 'delete') blocks.splice(i, 1);
          const after: Doc = { ...before, blocks };
          const prev = layout(before, { paper });
          const full = layout(after, { paper });
          const inc = relayout(prev, after, { paper }, i);
          expect(inc).toEqual(full);
        },
      ),
      { seed: 20261210, numRuns: 300 },
    );
  });

  test('US-041-AC1: incremental re-layout of the unchanged document from every block equals the full layout', () => {
    const d = seededScript(25, 11);
    const full = layout(d, { paper: 'letter' });
    for (let i = 0; i <= d.blocks.length; i += 1) expect(relayout(full, d, { paper: 'letter' }, i)).toEqual(full);
  });

  test('US-041-AC1: a 120-page builder-made document lays out in under 200 ms in Node', () => {
    const d = seededScript(300, 120);
    const warm = layout(d, { paper: 'letter' });
    expect(warm.pages.length).toBeGreaterThanOrEqual(120);
    // A performance budget needs a real elapsed time; nothing else in this suite reads a clock.
    // eslint-disable-next-line no-restricted-syntax -- W-B non-negotiable: 120 pages under 200 ms
    const start = performance.now();
    const result = layout(d, { paper: 'letter' });
    // eslint-disable-next-line no-restricted-syntax -- see above
    const elapsed = performance.now() - start;
    expect(result.pages.length).toBe(warm.pages.length);
    expect(elapsed).toBeLessThan(200);
  });
});

describe('US-041-AC2: page break rules', () => {
  test('US-041-AC2: a scene heading at the page bottom moves to the next page', () => {
    // Heading would sit on lines 50-51 with the action below it starting on line 52-53: it would be last.
    const d = doc(...filler(49), heading('INT. DINER - NIGHT'), action('Rain.'));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines).toHaveLength(49);
    expect(lastLine(p1!).kind).toBe('action');
    expect(p2!.lines.map(view)).toEqual(['scene_heading@15:INT. DINER - NIGHT', 'blank@0:', 'action@15:Rain.']);
    // Control: two lines higher, the heading and its action both fit.
    const fits = pagesOf(doc(...filler(47), heading('INT. DINER - NIGHT'), action('Rain.')));
    expect(fits).toHaveLength(1);
  });

  test('US-041-AC2: a shot at the page bottom moves to the next page', () => {
    const d = doc(...filler(49), shot('CLOSE ON THE CUP'), action('Steam.'));
    const [p1, p2] = pagesOf(d);
    expect(lastLine(p1!).kind).toBe('action');
    expect(p2!.lines[0]!.kind).toBe('shot');
  });

  test('US-041-AC2: a character cue stays with its first following line', () => {
    // The cue would be line 52, the last line; its dialog would start page 2.
    const d = doc(...filler(50), ...speech('MAYA', dialogLines(6)));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines).toHaveLength(50);
    expect(p1!.lines.some((l) => l.kind === 'character')).toBe(false);
    expect(p2!.lines.slice(0, 2).map(view)).toEqual(['character@35:MAYA', 'dialog@25:Dialog line 1 here.']);
    // A cue followed by an action is kept with it too.
    const [q1, q2] = pagesOf(doc(...filler(50), character('MAYA'), action('She leaves.')));
    expect(q1!.lines).toHaveLength(50);
    expect(q2!.lines.map(view)).toEqual(['character@35:MAYA', 'blank@0:', 'action@15:She leaves.']);
  });

  test('US-041-AC2: a parenthetical is never the last line on a page', () => {
    // Cue on 49, two dialog lines on 50-51, parenthetical on 52: it moves, the speech breaks before it.
    const d = doc(...filler(47), ...speech('MAYA', dialogLines(2), '(quietly)', 'Go.'));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines.slice(-4).map(view)).toEqual([
      'character@35:MAYA',
      'dialog@25:Dialog line 1 here.',
      'dialog@25:Dialog line 2 here.',
      'more@35:(MORE)',
    ]);
    expect(p2!.lines.map(view)).toEqual(["contd@35:MAYA (CONT'D)", 'parenthetical@30:(quietly)', 'dialog@25:Go.']);
    for (const p of pagesOf(d)) expect(lastLine(p).kind).not.toBe('parenthetical');
    // A parenthetical right after the cue, with the cue on line 51: cue, parenthetical and dialog move together.
    const [q1, q2] = pagesOf(doc(...filler(49), ...speech('JO', '(beat)', 'Fine.')));
    expect(q1!.lines).toHaveLength(49);
    expect(q2!.lines.map(view)).toEqual(['character@35:JO', 'parenthetical@30:(beat)', 'dialog@25:Fine.']);
  });

  test('US-041-AC2: a dialog block with 3 lines at a boundary moves whole', () => {
    // Cue on 50, dialog on 51-53: one line would move, so the dialog (and its cue) moves whole.
    const d = doc(...filler(48), ...speech('MAYA', dialogLines(3)));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines).toHaveLength(48);
    expect(p2!.lines.map(view)).toEqual([
      'character@35:MAYA',
      'dialog@25:Dialog line 1 here.',
      'dialog@25:Dialog line 2 here.',
      'dialog@25:Dialog line 3 here.',
    ]);
    expect(pagesOf(d).flatMap((p) => p.lines).some((l) => l.kind === 'more' || l.kind === 'contd')).toBe(false);
  });

  test("US-041-AC2: a dialog block that can leave at least 2 lines and move at least 2 splits with (MORE) and (CONT'D)", () => {
    const d = doc(...filler(46), ...speech('MAYA', dialogLines(5)));
    const pages = pagesOf(d);
    const [p1, p2] = pages;
    const cue = d.blocks.find((b) => b.kind === 'element' && b.type === 'character')!;
    expect(p1!.lines).toHaveLength(52);
    expect(p1!.lines.slice(-5).map(view)).toEqual([
      'character@35:MAYA',
      'dialog@25:Dialog line 1 here.',
      'dialog@25:Dialog line 2 here.',
      'dialog@25:Dialog line 3 here.',
      'more@35:(MORE)',
    ]);
    expect(p2!.lines.map(view)).toEqual(["contd@35:MAYA (CONT'D)", 'dialog@25:Dialog line 4 here.', 'dialog@25:Dialog line 5 here.']);
    expect(lastLine(p1!)).toEqual({ blockId: cue.id, kind: 'more', col: 35, text: '(MORE)', spans: [{ text: '(MORE)' }] });
    expect(p2!.lines[0]).toEqual({ blockId: cue.id, kind: 'contd', col: 35, text: "MAYA (CONT'D)", spans: [{ text: "MAYA (CONT'D)" }] });
  });

  test('US-041-AC2: a 3-line action at a boundary moves whole; a 4-line action splits two and two', () => {
    const [p1, p2] = pagesOf(doc(...filler(49), action(actionLines(3))));
    expect(p1!.lines).toHaveLength(49);
    expect(p2!.lines.map((l) => l.text)).toEqual(['Action line 1.', 'Action line 2.', 'Action line 3.']);

    const [q1, q2] = pagesOf(doc(...filler(49), action(actionLines(4))));
    expect(q1!.lines.slice(-2).map((l) => l.text)).toEqual(['Action line 1.', 'Action line 2.']);
    expect(q2!.lines.map((l) => l.text)).toEqual(['Action line 3.', 'Action line 4.']);
  });

  test('US-041-AC2: text splits only if at least two lines stay and two move', () => {
    const [p1, p2] = pagesOf(doc(...filler(49), textElement(actionLines(3))));
    expect(p1!.lines).toHaveLength(49);
    expect(p2!.lines).toHaveLength(3);
    const [q1, q2] = pagesOf(doc(...filler(49), textElement(actionLines(5))));
    expect(q1!.lines.slice(-2).map(view)).toEqual(['text@15:Action line 1.', 'text@15:Action line 2.']);
    expect(q2!.lines).toHaveLength(3);
  });

  test('US-041-AC2: rules chain: a heading followed by a character cue at the page bottom both move', () => {
    // Heading on 49, cue on 51, dialog on 52-53: the dialog cannot split, the cue cannot be parted from it,
    // and the heading cannot be the last element, so all three start page 2.
    const d = doc(...filler(47), heading('EXT. ROOF - NIGHT'), ...speech('MAYA', dialogLines(2)));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines).toHaveLength(47);
    expect(p2!.lines.map(view)).toEqual([
      'scene_heading@15:EXT. ROOF - NIGHT',
      'blank@0:',
      'character@35:MAYA',
      'dialog@25:Dialog line 1 here.',
      'dialog@25:Dialog line 2 here.',
    ]);
  });

  test('US-041-AC2: rules chain: a heading, cue and long dialog split inside the dialog, never after the heading', () => {
    const d = doc(...filler(43), heading('EXT. ROOF - NIGHT'), ...speech('MAYA', dialogLines(8)));
    const [p1, p2] = pagesOf(d);
    expect(p1!.lines.slice(-8).map(view)).toEqual([
      'scene_heading@15:EXT. ROOF - NIGHT',
      'blank@0:',
      'character@35:MAYA',
      'dialog@25:Dialog line 1 here.',
      'dialog@25:Dialog line 2 here.',
      'dialog@25:Dialog line 3 here.',
      'dialog@25:Dialog line 4 here.',
      'more@35:(MORE)',
    ]);
    expect(p2!.lines.map((l) => l.kind)).toEqual(['contd', 'dialog', 'dialog', 'dialog', 'dialog']);
  });

  test('US-041-AC2: when no break satisfies the rules, the page is filled and nothing is lost', () => {
    // Decision without the owner: 60 shots in a row leave no legal break; the page is filled to its limit.
    const d = doc(...Array.from({ length: 60 }, (_, i) => shot(`SHOT ${i + 1}`)));
    const pages = pagesOf(d);
    expect(pages[0]!.lines).toHaveLength(51);
    expect(pages.flatMap((p) => p.lines).filter((l) => l.kind === 'shot')).toHaveLength(60);
  });
});

describe('US-041-AC3: page numbers', () => {
  test('US-041-AC3: page 1 has no number; page 2 shows "2." at top right', () => {
    const pages = pagesOf(doc(action(actionLines(160))));
    expect(pages.map((p) => p.number)).toEqual([1, 2, 3, 4]);
    expect(pageNumberLabel(pages[0]!)).toBeNull();
    expect(pageNumberLabel(pages[1]!)).toEqual({ text: '2.', col: 73 });
    expect(pageNumberLabel(pages[3]!)).toEqual({ text: '4.', col: 73 });
    expect(pageNumberLabel({ number: 10, lines: [] })).toEqual({ text: '10.', col: 72 });
    // The number is not a body line.
    expect(pages.flatMap((p) => p.lines).some((l) => /^\d+\.$/.test(l.text))).toBe(false);
  });

  test('US-041-AC3: an empty document is one unnumbered page with no lines', () => {
    const { pages } = layout(doc(), { paper: 'letter' });
    expect(pages).toEqual([{ number: 1, lines: [] }]);
    expect(pageNumberLabel(pages[0]!)).toBeNull();
  });
});
