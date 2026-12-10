import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { layout } from '../../../src/core/layout';
import {
  action,
  beat,
  act,
  character,
  dialog,
  doc,
  element,
  heading,
  parenthetical,
  raw,
  shot,
  speech,
  textElement,
  transition,
} from '../../../src/core/model';
import type { ElementType, LayoutLine } from '../../../src/core/model';
import { allLines, bodyLines, view, words } from './helpers';

const one = (...blocks: Parameters<typeof doc>) => layout(doc(...blocks), { paper: 'letter' });

describe('US-040-AC1: wrapping at the characters per line in the layout table', () => {
  test('US-040-AC1: a 61-character Action line wraps to two lines, a 60-character line does not', () => {
    const sixty = words(60);
    const sixtyOne = words(61);
    expect([...sixty].length).toBe(60);
    expect([...sixtyOne].length).toBe(61);

    const a = bodyLines(one(action(sixty)));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: 'action', col: 15, text: sixty });

    const b = bodyLines(one(action(sixtyOne)));
    expect(b).toHaveLength(2);
    expect(b.every((l) => l.kind === 'action' && l.col === 15)).toBe(true);
    expect([...b[0]!.text].length).toBeLessThanOrEqual(60);
    expect(`${b[0]!.text} ${b[1]!.text}`).toBe(sixtyOne);
  });

  const table: [ElementType, number, number][] = [
    ['scene_heading', 15, 60],
    ['action', 15, 60],
    ['shot', 15, 60],
    ['text', 15, 60],
    ['character', 35, 40],
    ['dialog', 25, 35],
    ['parenthetical', 30, 30],
  ];
  for (const [type, col, width] of table) {
    test(`US-040-AC1: ${type} starts at column ${col} and wraps at ${width} characters`, () => {
      const fits = words(width);
      const over = words(width + 1);
      const a = bodyLines(one(element(type, fits)));
      expect(a.map(view)).toEqual([`${type}@${col}:${fits}`]);
      const b = bodyLines(one(element(type, over)));
      expect(b).toHaveLength(2);
      for (const l of b) {
        expect(l.col).toBe(col);
        expect([...l.text].length).toBeLessThanOrEqual(width);
      }
      expect(`${b[0]!.text} ${b[1]!.text}`).toBe(over);
    });
  }

  test('US-040-AC1: a transition is right-aligned within the 60 columns from margin 15', () => {
    const lines = bodyLines(one(transition('CUT TO:')));
    expect(lines).toEqual([{ blockId: expect.any(String), kind: 'transition', col: 15 + 60 - 7, text: 'CUT TO:', spans: [{ text: 'CUT TO:' }] }]);
    const long = words(61);
    const wrapped = bodyLines(one(transition(long)));
    expect(wrapped).toHaveLength(2);
    for (const l of wrapped) expect(l.col + [...l.text].length).toBe(75);
  });

  test('US-040-AC1: emphasis markers are not counted; spans keep their emphasis and concatenate to the text', () => {
    // 60 visible characters split across emphasised spans: the Fountain markers (** _ *) are not in the model at all.
    const visible = words(60);
    const spans = [
      { text: visible.slice(0, 20), bold: true },
      { text: visible.slice(20, 40) },
      { text: visible.slice(40), italic: true, underline: true },
    ];
    const lines = bodyLines(one(action(spans)));
    expect(lines).toHaveLength(1);
    expect(lines[0]!.spans).toEqual(spans);
    // Over the limit by one visible character: wraps, and spans are split at the wrap with their flags kept.
    const over = [{ text: `${visible.slice(0, 55)} `, bold: true }, { text: 'abcdef', italic: true }];
    const wrapped = bodyLines(one(action(over)));
    expect(wrapped.map((l) => l.text)).toEqual([visible.slice(0, 55), 'abcdef']);
    expect(wrapped[0]!.spans).toEqual([{ text: visible.slice(0, 55), bold: true }]);
    expect(wrapped[1]!.spans).toEqual([{ text: 'abcdef', italic: true }]);
  });

  test('US-040-AC1: width is counted in Unicode code points, one column each', () => {
    // 60 astral characters (two UTF-16 units each) fit on one line; 61 do not.
    const sixty = '😀'.repeat(60);
    expect(sixty.length).toBe(120);
    expect(bodyLines(one(action(sixty)))).toHaveLength(1);
    const wrapped = bodyLines(one(action('😀'.repeat(61))));
    expect(wrapped.map((l) => [...l.text].length)).toEqual([60, 1]);
    // Accented and CJK characters count one column each too.
    expect(bodyLines(one(action('é'.repeat(60))))).toHaveLength(1);
    expect(bodyLines(one(action('字'.repeat(61))))).toHaveLength(2);
  });

  test('US-040-AC1: line breaks are the same on US Letter and A4', () => {
    const d = doc(heading('INT. KITCHEN - NIGHT'), action(words(250)), ...speech('MAYA', '(quietly)', words(140)));
    const strip = (pages: ReturnType<typeof layout>['pages']) => allLines(pages).map(view);
    expect(strip(layout(d, { paper: 'letter' }).pages)).toEqual(strip(layout(d, { paper: 'a4' }).pages));
  });

  test('US-040-AC1: a hard line break inside an element starts a new line', () => {
    const lines = bodyLines(one(action('First line.\nSecond line.')));
    expect(lines.map((l) => l.text)).toEqual(['First line.', 'Second line.']);
  });

  test('US-040-AC1: raw blocks are laid out as action lines; acts and beats produce no lines', () => {
    const d = doc(act('ACT ONE'), beat('Setup', { description: 'x' }), raw('[[unsupported note]]', 'note'), action('After.'));
    const lines = allLines(layout(d, { paper: 'letter' }).pages);
    expect(lines.map(view)).toEqual(['action@15:[[unsupported note]]', 'blank@0:', 'action@15:After.']);
    expect(lines[0]!.blockId).toBe(d.blocks[2]!.id);
  });

  test('US-040-AC1: the engine is a pure function: no DOM, canvas, Intl, locale call or clock', () => {
    const dir = resolve(__dirname, '../../../src/core/layout');
    const files = readdirSync(dir).filter((n) => n.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const src = readFileSync(resolve(dir, name), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(src, name).not.toMatch(/\b(window|document|navigator|globalThis|Intl|canvas|OffscreenCanvas|Date|performance|crypto)\b/);
      expect(src, name).not.toMatch(/toLocale\w*|localeCompare|measureText|getComputedStyle|setTimeout/);
      expect(src, name).not.toMatch(/from '(?!\.\/|\.\.\/model|\.\.\/constants)/);
    }
    const d = doc(heading('INT. A - DAY'), action(words(400)));
    expect(layout(d, { paper: 'a4' })).toEqual(layout(d, { paper: 'a4' }));
  });
});

describe('US-040-AC2: words longer than the column', () => {
  test('US-040-AC2: a word longer than the column is broken at the column width', () => {
    const long = 'x'.repeat(130);
    expect(bodyLines(one(action(long))).map((l) => l.text)).toEqual(['x'.repeat(60), 'x'.repeat(60), 'x'.repeat(10)]);
    expect(bodyLines(one(dialog('y'.repeat(36)))).map((l) => l.text)).toEqual(['y'.repeat(35), 'y']);
    expect(bodyLines(one(parenthetical(`(${'z'.repeat(40)})`))).map((l) => [...l.text].length)).toEqual([30, 12]);
  });

  test('US-040-AC2: a long word after shorter words starts a new line and is then broken at the column width', () => {
    const lines = bodyLines(one(action(`Go to ${'w'.repeat(70)} now`)));
    expect(lines.map((l) => l.text)).toEqual(['Go to', 'w'.repeat(60), `${'w'.repeat(10)} now`]);
  });
});

describe('US-040-AC3: blank lines between elements', () => {
  test('US-040-AC3: one blank line precedes every element, none inside a speech, none above the first element', () => {
    const d = doc(
      heading('INT. DINER - NIGHT'),
      action('Rain on the glass.'),
      ...speech('MAYA', '(quietly)', 'Is this seat taken?', '(beat)', 'It is now.'),
      character('JO'),
      dialog('Sit.'),
      shot('CLOSE ON MAYA'),
      textElement('A card reads: OPEN'),
      transition('CUT TO:'),
    );
    expect(allLines(layout(d, { paper: 'letter' }).pages).map(view)).toEqual([
      'scene_heading@15:INT. DINER - NIGHT',
      'blank@0:',
      'action@15:Rain on the glass.',
      'blank@0:',
      'character@35:MAYA',
      'parenthetical@30:(quietly)',
      'dialog@25:Is this seat taken?',
      'parenthetical@30:(beat)',
      'dialog@25:It is now.',
      'blank@0:',
      'character@35:JO',
      'dialog@25:Sit.',
      'blank@0:',
      'shot@15:CLOSE ON MAYA',
      'blank@0:',
      'text@15:A card reads: OPEN',
      'blank@0:',
      'transition@68:CUT TO:',
    ]);
  });

  test('US-040-AC3: blank lines carry no block id, column 0, no text and no spans', () => {
    const lines = allLines(one(action('a'), action('b')).pages);
    expect(lines[1]).toEqual({ blockId: null, kind: 'blank', col: 0, text: '', spans: [] } satisfies LayoutLine);
  });

  test('US-040-AC3: the first element on a page has no blank line above it', () => {
    // 26 one-line actions: 1 + 25 * 2 = 51 lines on page 1; the 27th starts page 2 with no blank above it.
    const d = doc(...Array.from({ length: 27 }, (_, i) => action(`Line ${i + 1}.`)));
    const { pages } = layout(d, { paper: 'letter' });
    expect(pages).toHaveLength(2);
    expect(pages[0]!.lines.at(-1)!.text).toBe('Line 26.');
    expect(pages[1]!.lines.map(view)).toEqual(['action@15:Line 27.']);
  });

  test('US-040-AC3: builder-made documents match the committed golden layouts', async () => {
    const { goldenCases, goldenHash } = await import('./golden');
    const dir = resolve(__dirname, '../../golden/layout');
    for (const c of goldenCases()) {
      const golden = JSON.parse(readFileSync(resolve(dir, `${c.name}.json`), 'utf8')) as {
        paper: string;
        pageCount: number;
        firstLines: string[];
        sha256: string;
      };
      const result = layout(c.doc, { paper: c.paper });
      expect(result.pages.length, c.name).toBe(golden.pageCount);
      expect(result.pages.map((p) => p.lines[0]?.text ?? ''), c.name).toEqual(golden.firstLines);
      expect(goldenHash(result.pages), c.name).toBe(golden.sha256);
    }
  });
});
