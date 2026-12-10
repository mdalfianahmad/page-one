import { mkdtempSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { read, write } from '../../../src/core/fountain';
import {
  action,
  act,
  beat,
  character,
  dialog,
  doc as makeDoc,
  heading,
  isEncodingError,
  parenthetical,
  plainText,
  shot,
  textElement,
  transition,
} from '../../../src/core/model';
import type { Block, Doc, ElementBlock, ElementType } from '../../../src/core/model';
import { fixtureText } from '../../support/fixtures';

function doc(text: string | Uint8Array): Doc {
  const result = read(text);
  if (isEncodingError(result)) throw new Error(`unexpected encoding error: ${result.message}`);
  return result;
}

/** Replace one element's text the way the editor does: new spans, `src` removed. */
function editElement(d: Doc, index: number, text: string): Doc {
  const blocks = d.blocks.slice();
  const old = blocks[index] as ElementBlock;
  const edited: ElementBlock = { ...old, spans: [{ text }] };
  delete edited.src;
  blocks[index] = edited;
  return { ...d, blocks };
}

/** The changed region between two strings: [prefix length, old middle, new middle]. */
function changedRegion(a: string, b: string): { start: number; oldPart: string; newPart: string } {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return { start, oldPart: a.slice(start, endA), newPart: b.slice(start, endB) };
}

const shape = (b: Block): string => {
  switch (b.kind) {
    case 'act':
      return `act|${b.title}`;
    case 'beat':
      return `beat|${b.title}|${b.description}|${b.done}`;
    case 'raw':
      return `raw|${b.text}`;
    case 'element':
      return `${b.type}|${plainText(b)}|${b.summary ?? ''}|${b.storyline ?? ''}`;
  }
};

describe('US-072 round-trip fidelity', () => {
  test('US-072-AC1: editing one Action paragraph of late-shift changes only that paragraph\'s bytes', () => {
    const original = fixtureText('late-shift.fountain');
    const d = doc(original);
    const index = d.blocks.findIndex(
      (b) => b.kind === 'element' && b.type === 'action' && plainText(b).startsWith('Rows of machines hum.'),
    );
    expect(index).toBeGreaterThan(0);
    const saved = write(editElement(d, index, 'Rows of machines hum. Every one of them.'));
    expect(saved).not.toBe(original);
    const region = changedRegion(original, saved);
    const paragraphStart = original.indexOf('Rows of machines hum.');
    const paragraphEnd = original.indexOf('\n', paragraphStart);
    // Everything outside the edited paragraph is identical.
    expect(region.start).toBeGreaterThanOrEqual(paragraphStart);
    expect(region.start + region.oldPart.length).toBeLessThanOrEqual(paragraphEnd);
    expect(saved.slice(0, paragraphStart)).toBe(original.slice(0, paragraphStart));
    expect(saved.slice(saved.indexOf('\n', paragraphStart))).toBe(original.slice(paragraphEnd));
  });

  test('US-072-AC2: editing one paragraph of messy-ai leaves every other line byte-identical', () => {
    const original = fixtureText('messy-ai.fountain');
    const d = doc(original);
    const index = d.blocks.findIndex(
      (b) => b.kind === 'element' && b.type === 'action' && plainText(b).startsWith('Wind.'),
    );
    expect(index).toBeGreaterThan(0);
    const saved = write(editElement(d, index, 'Wind. Nothing else.'));
    const before = original.split('\r\n');
    const after = saved.split('\r\n');
    expect(after.length).toBe(before.length);
    const changed = before.map((line, i) => (line === after[i] ? -1 : i)).filter((i) => i >= 0);
    expect(changed).toEqual([before.indexOf('Wind. The city below, all of it awake.')]);
    expect(after[changed[0] ?? -1]).toBe('Wind. Nothing else.');
    // Unsupported features and odd spacing survive untouched.
    for (const kept of ['DEV ^', '> THE END OF THE BEGINNING <', 'rosa (v.o.)', 'Maya', '.ROOFTOP - LATER']) {
      expect(after).toContain(kept);
    }
  });

  test('US-072-AC3: opening and closing a file with no edit leaves bytes and modification time unchanged', () => {
    const dir = mkdtempSync(join(tmpdir(), 'page-one-w-a-'));
    try {
      for (const name of ['late-shift.fountain', 'messy-ai.fountain', 'feature-120.fountain']) {
        const path = join(dir, name);
        writeFileSync(path, readFileSync(join(__dirname, '../../../fixtures', name)));
        const bytesBefore = readFileSync(path);
        const mtimeBefore = statSync(path).mtimeMs;
        // Open: decode and read. Close: serialise; a save happens only if the text differs.
        const opened = doc(new Uint8Array(readFileSync(path)));
        const serialised = write(opened);
        expect(Buffer.from(serialised, 'utf8').equals(bytesBefore)).toBe(true);
        if (serialised !== bytesBefore.toString('utf8')) writeFileSync(path, serialised);
        expect(readFileSync(path).equals(bytesBefore)).toBe(true);
        expect(statSync(path).mtimeMs).toBe(mtimeBefore);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('US-072-AC4: each element type saves and reopens as the same element, with forcing only where needed', () => {
    const built = makeDoc(
      heading('INT. HOUSE - DAY', { summary: 'A summary.', storyline: 'A story' }),
      action('She enters.'),
      character('Mary Jane'),
      dialog('Hello.'),
      parenthetical('(beat)'),
      dialog('Bye.'),
      character('BOB (V.O.)'),
      dialog('Hi.'),
      heading('ROOFTOP - LATER'),
      action('THE ROOF IS EMPTY.'),
      transition('SLOW FADE'),
      transition('CUT TO:'),
      shot('CLOSE ON THE KNIFE'),
      textElement('Chapter one'),
    );
    const text = write(built);
    expect(text).toContain('\n@Mary Jane\n');
    expect(text).toContain('\nBOB (V.O.)\n');
    expect(text).toContain('\n.ROOFTOP - LATER\n');
    expect(text).toContain('\n!THE ROOF IS EMPTY.\n');
    expect(text).toContain('\n> SLOW FADE\n');
    expect(text).toContain('\nCUT TO:\n');
    expect(text).toContain('\nCLOSE ON THE KNIFE [[shot]]\n');
    expect(text).toContain('\nChapter one [[text]]\n');
    expect(text.startsWith('INT. HOUSE - DAY\n')).toBe(true);
    const back = doc(text);
    expect(back.blocks.map(shape)).toEqual(built.blocks.map(shape));
    expect(back.diagnostics).toEqual([]);
  });
});

// ---- Non-negotiables ------------------------------------------------------------

const LINES = [
  'INT. HOUSE - DAY', 'EXT. PARK', '.FORCED', 'int. lower', 'BOB', 'MAYA (V.O.)', '@Mixed', 'Maya', '(quietly)',
  'Hello there.', 'CUT TO:', '> FADE OUT.', '> CENTRED <', '!SHOUT', 'Action with **bold** and *it*.', '_u_',
  '# Act', '## Beat', '### Deep', '= summary', '[[beat: done]]', '[[storyline: S]]', '[[note]]', '/* c */', '/* open',
  '*/', '~lyric', '===', 'DEV ^', 'INT. X #1#', 'CLOSE [[shot]]', 'Words [[text]]', 'Title: T', 'Contact:', '\tindented',
  '  spaced  ', '', '', '', ' ', '\\*esc', 'ÉTÉ', '/* page-one', 'paper: a4', 'scratchpad:', 'note *\\/ x', 'Ⅻ 🎬',
];

const fountainish = fc
  .tuple(
    fc.array(fc.constantFrom(...LINES), { maxLength: 60 }),
    fc.constantFrom('\n', '\r\n'),
    fc.boolean(),
    fc.boolean(),
  )
  .map(([lines, eol, bom, finalEol]) => (bom ? '﻿' : '') + lines.join(eol) + (finalEol ? eol : ''));

describe('Fountain non-negotiables', () => {
  test('US-072-AC3: write(read(x)) equals x byte for byte for every fixture and 1,000 seeded inputs', () => {
    for (const name of ['late-shift.fountain', 'messy-ai.fountain', 'feature-120.fountain']) {
      const text = fixtureText(name);
      expect(write(doc(text))).toBe(text);
    }
    fc.assert(
      fc.property(fountainish, (x) => {
        expect(write(doc(x))).toBe(x);
      }),
      { seed: 72003, numRuns: 1000 },
    );
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 300 }), (x) => {
        expect(write(doc(x))).toBe(x);
      }),
      { seed: 72004, numRuns: 1000 },
    );
  });

  test('US-072-AC1: after editing any one block, only that block\'s bytes differ', () => {
    fc.assert(
      fc.property(fountainish, fc.nat(), (x, pick) => {
        const d = doc(x);
        const idx = d.blocks
          .map((b, i) => (b.kind === 'element' ? i : -1))
          .filter((i) => i >= 0);
        if (idx.length === 0) return;
        const i = idx[pick % idx.length] ?? 0;
        const own = d.blocks[i]?.src?.text ?? '';
        const out = write(editElement(d, i, 'Edited words.'));
        const region = changedRegion(x, out);
        const changedEnd = region.start + region.oldPart.length;
        // The changed bytes of the input lie inside one occurrence of the edited block's own source.
        let inside = false;
        for (let o = x.indexOf(own); o !== -1 && !inside; o = x.indexOf(own, o + 1)) {
          inside = o <= region.start && changedEnd <= o + own.length;
        }
        expect(inside).toBe(true);
        expect(out).toContain('Edited words.');
      }),
      { seed: 72001, numRuns: 1000 },
    );
  });

  test('US-072-AC4: builder documents read back as the same element types and text', () => {
    const word = fc.constantFrom('the', 'door', 'Maya', 'DEV', 'opens', 'INT.', 'to:', 'TO:', 'x', 'quiet', 'Café');
    const words = fc.array(word, { minLength: 1, maxLength: 5 }).map((w) => w.join(' '));
    const upper = words.map((w) => w.toUpperCase());
    const block = fc.oneof(
      words.map((t) => [action(t)]),
      upper.map((t) => [action(t)]),
      fc.tuple(words, words).map(([n, l]) => [character(n), dialog(l)]),
      fc.tuple(upper, words, words).map(([n, p, l]) => [character(n), parenthetical(`(${p})`), dialog(l)]),
      words.map((t) => [heading(t)]),
      fc.tuple(upper, words, words).map(([t, s, st]) => [heading(`INT. ${t}`, { summary: s, storyline: st })]),
      words.map((t) => [transition(t)]),
      upper.map((t) => [shot(t)]),
      words.map((t) => [textElement(t)]),
      words.map((t) => [act(t)]),
      fc.tuple(words, words, fc.boolean()).map(([t, de, done]) => [beat(t, { description: de, done })]),
    );
    fc.assert(
      fc.property(fc.array(block, { maxLength: 12 }), fc.constantFrom('\n' as const, '\r\n' as const), (parts, eol) => {
        const built = makeDoc({ eol }, ...parts.flat());
        const back = doc(write(built));
        expect(back.blocks.map(shape)).toEqual(built.blocks.map(shape));
      }),
      { seed: 72005, numRuns: 1000 },
    );
    const meta = makeDoc(
      { titlePage: [{ key: 'Title', value: 'T' }, { key: 'Contact', value: 'a@b.c\n+1 2' }], paper: 'a4', scratchpad: 'Line */ one\n\nthree' },
      action('**Bold** *it* _u_ \\ and * literal'),
    );
    const back = doc(write(meta));
    expect(back.titlePage).toEqual(meta.titlePage);
    expect(back.paper).toBe('a4');
    expect(back.scratchpad).toBe('Line */ one\n\nthree');
    expect((back.blocks[0] as ElementBlock).spans).toEqual((meta.blocks[0] as ElementBlock).spans);
  });

  test('US-098-AC11: reading feature-120.fountain takes under 200 ms in Node', () => {
    const text = fixtureText('feature-120.fountain');
    read(text);
    // A performance budget needs a real elapsed time; nothing else in this suite reads a clock.
    // eslint-disable-next-line no-restricted-syntax -- US-098 non-negotiable: reading feature-120 under 200 ms
    const start = performance.now();
    const d = read(text);
    // eslint-disable-next-line no-restricted-syntax -- see above
    const elapsed = performance.now() - start;
    expect(isEncodingError(d)).toBe(false);
    expect(elapsed).toBeLessThan(200);
  });
});

export type { ElementType };
