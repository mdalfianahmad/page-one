import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { merge3 } from '../../../src/core/sync';

const crlf = (s: string) => s.replace(/\n/g, '\r\n');

/** Paragraph keys: non-blank lines joined, trailing blank lines dropped (the same unit the PRD names). */
function paragraphs(text: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let inGap = false;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line === '') { inGap = true; continue; }
    if (inGap && cur.length) { out.push(cur.join('\n')); cur = []; }
    inGap = false;
    cur.push(line);
  }
  if (cur.length) out.push(cur.join('\n'));
  return out;
}

const BASE = 'INT. ROOM - DAY\n\nAnna sits.\n\nBEN\nHello.\n\nCUT TO:\n';

describe('merge3', () => {
  test('US-097-AC1: changes in different paragraphs are both kept, no conflict', () => {
    const ours = 'INT. ROOM - DAY\n\nAnna sits and waits.\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nAnna sits.\n\nBEN\nHello, Anna.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe('INT. ROOM - DAY\n\nAnna sits and waits.\n\nBEN\nHello, Anna.\n\nCUT TO:\n');
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC1: adjacent paragraphs changed by different sides are both kept', () => {
    const ours = 'INT. ROOM - NIGHT\n\nAnna sits.\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nAnna stands.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe('INT. ROOM - NIGHT\n\nAnna stands.\n\nBEN\nHello.\n\nCUT TO:\n');
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC2: both changed the same paragraph differently: theirs in result, ours in conflicts', () => {
    const ours = 'INT. ROOM - DAY\n\nAnna sits by the window.\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nAnna sits on the floor.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe(theirs);
    expect(r.conflicts).toEqual([{ ours: 'Anna sits by the window.\n\n' }]);
  });

  test('US-097-AC3: identical change on both sides appears once, no conflict', () => {
    const both = 'INT. ROOM - DAY\n\nAnna sits. She waits.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, both, both);
    expect(r.text).toBe(both);
    expect(r.conflicts).toEqual([]);
    expect(r.text.match(/She waits/g)).toHaveLength(1);
  });

  test('US-097-AC3: identical inserted paragraph on both sides appears once', () => {
    const both = 'INT. ROOM - DAY\n\nAnna sits.\n\nA dog barks.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, both, both);
    expect(r.text).toBe(both);
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC4: theirs deleted a paragraph ours edited: absent, ours in conflicts', () => {
    const ours = 'INT. ROOM - DAY\n\nAnna sits alone.\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe(theirs);
    expect(r.text).not.toContain('Anna sits');
    expect(r.conflicts).toEqual([{ ours: 'Anna sits alone.\n\n' }]);
  });

  test('US-097-AC4: ours deleted a paragraph theirs edited: theirs in result, no conflict', () => {
    const ours = 'INT. ROOM - DAY\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nAnna sits alone.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe(theirs);
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC5: both inserted at the same position: theirs first, then ours, no conflict', () => {
    const ours = 'INT. ROOM - DAY\n\nAnna sits.\n\nOURS NEW.\n\nBEN\nHello.\n\nCUT TO:\n';
    const theirs = 'INT. ROOM - DAY\n\nAnna sits.\n\nTHEIRS NEW.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe('INT. ROOM - DAY\n\nAnna sits.\n\nTHEIRS NEW.\n\nOURS NEW.\n\nBEN\nHello.\n\nCUT TO:\n');
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC5: both appended at the end: theirs first, then ours', () => {
    const ours = `${BASE}\nOURS END.\n`;
    const theirs = `${BASE}\nTHEIRS END.\n`;
    const r = merge3(BASE, ours, theirs);
    expect(r.text).toBe(`${BASE}\nTHEIRS END.\n\nOURS END.\n`);
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC6: unchanged paragraphs are byte-identical and LF is preserved', () => {
    const base = 'Title:  Odd  spacing \n\n  INDENTED line\n\tTabbed\n\n\n\nLast para.\n';
    const ours = 'Title:  Odd  spacing \n\n  INDENTED line\n\tTabbed\n\n\n\nLast para edited.\n';
    const r = merge3(base, ours, base);
    expect(r.text).toBe(ours);
    expect(r.text.startsWith('Title:  Odd  spacing \n\n  INDENTED line\n\tTabbed\n\n\n\n')).toBe(true);
    expect(r.text).not.toContain('\r');
  });

  test('US-097-AC6: CRLF file stays CRLF, unchanged paragraphs byte-identical, ours converted', () => {
    const base = crlf(BASE);
    const theirs = crlf('INT. ROOM - DAY\n\nAnna sits.\n\nBEN\nHello, Anna.\n\nCUT TO:\n');
    // The app serialises with LF here; the file on disk is CRLF.
    const ours = 'INT. ROOM - DAY\n\nAnna sits and waits.\n\nBEN\nHello.\n\nCUT TO:\n';
    const r = merge3(base, ours, theirs);
    expect(r.text).toBe(crlf('INT. ROOM - DAY\n\nAnna sits and waits.\n\nBEN\nHello, Anna.\n\nCUT TO:\n'));
    expect(r.text.replace(/\r\n/g, '')).not.toContain('\n');
    expect(r.conflicts).toEqual([]);
  });

  test('US-097-AC6: a file with no change on either side is returned byte for byte (LF and CRLF)', () => {
    for (const t of [BASE, crlf(BASE), 'No newline at end', '\n\nLeading blanks\n\n']) {
      expect(merge3(t, t, t)).toEqual({ text: t, conflicts: [] });
    }
  });

  test('US-097-AC1: property (fixed seed): no paragraph either side changed or added is lost silently; output deterministic', () => {
    const para = fc.constantFrom('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'BEN\nHi.', 'CUT TO:', 'x y z');
    const doc = fc.array(para, { maxLength: 8 });
    const join = (ps: string[], eol: string) => ps.map((p) => p.replace(/\n/g, eol) + eol + eol).join('');
    fc.assert(
      fc.property(doc, doc, doc, fc.boolean(), (b, o, t, useCrlf) => {
        const eol = useCrlf ? '\r\n' : '\n';
        const base = join(b, eol);
        const ours = join(o, eol);
        const theirs = join(t, eol);
        const r = merge3(base, ours, theirs);
        expect(merge3(base, ours, theirs)).toEqual(r);
        const kept = new Set([...paragraphs(r.text), ...r.conflicts.flatMap((c) => paragraphs(c.ours))]);
        const baseSet = new Set(b);
        for (const p of [...o, ...t]) {
          if (!baseSet.has(p)) expect(kept.has(p)).toBe(true);
        }
        // A paragraph that occurs once in base and is kept once by both sides is not lost either.
        // (Repeated identical paragraphs can be aligned more than one way, so they are left out here.)
        const once = (xs: string[], p: string) => xs.filter((q) => q === p).length === 1;
        for (const p of b) if (once(b, p) && once(o, p) && once(t, p)) expect(kept.has(p)).toBe(true);
        if (useCrlf && r.text.length) expect(r.text.replace(/\r\n/g, '')).not.toContain('\n');
      }),
      { seed: 97, numRuns: 1500 },
    );
  });
});
