import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { read } from '../../../src/core/fountain';
import { action, isEncodingError, plainText } from '../../../src/core/model';
import type { Block, Doc, ElementBlock } from '../../../src/core/model';
import { fixtureText } from '../../support/fixtures';

function doc(text: string | Uint8Array): Doc {
  const result = read(text);
  if (isEncodingError(result)) throw new Error(`unexpected encoding error: ${result.message}`);
  return result;
}

/** A compact view of a block: kind/type and its plain text. */
function view(b: Block): string {
  switch (b.kind) {
    case 'act':
      return `act:${b.title}`;
    case 'beat':
      return `beat:${b.title}|${b.description}|${b.done ? 'done' : 'open'}`;
    case 'raw':
      return `raw:${b.reason}:${b.text}`;
    case 'element':
      return `${b.type}:${plainText(b)}`;
  }
}

const views = (text: string): string[] => doc(text).blocks.map(view);
const elements = (text: string): ElementBlock[] =>
  doc(text).blocks.filter((b): b is ElementBlock => b.kind === 'element');

describe('US-098 reading Fountain files', () => {
  test('US-098-AC1: title page keys are read in order; an indented continuation extends the previous value', () => {
    const d = doc(fixtureText('late-shift.fountain'));
    expect(d.titlePage.map((f) => f.key)).toEqual(['Title', 'Credit', 'Author', 'Source', 'Copyright', 'Contact']);
    expect(d.titlePage[0]).toEqual({ key: 'Title', value: 'The Late Shift' });
    expect(d.titlePage[5]).toEqual({ key: 'Contact', value: 'test@example.com\n+65 0000 0000' });

    const custom = doc('Title: A\nDraft date: 1 May\nNotes: first line\n    second line\n\nINT. ROOM - DAY\n');
    expect(custom.titlePage).toEqual([
      { key: 'Title', value: 'A' },
      { key: 'Draft date', value: '1 May' },
      { key: 'Notes', value: 'first line\nsecond line' },
    ]);
    expect(custom.blocks.map(view)).toEqual(['scene_heading:INT. ROOM - DAY']);

    // Keys must come before the first blank line: a later key-like line is not a title field.
    const late = doc('\nTitle: Not a title\n');
    expect(late.titlePage).toEqual([]);
  });

  test('US-098-AC2: "# " is an act, "## " a beat with optional description and done marker', () => {
    expect(
      views('# Act One\n\n## Once upon a time\n\n= She waits.\n\n[[beat: done]]\n\n## Every day\n\n[[beat: done]]\n\n## Until one day\n\n= Things change.\n\nAction here.\n'),
    ).toEqual([
      'act:Act One',
      'beat:Once upon a time|She waits.|done',
      'beat:Every day||done',
      'beat:Until one day|Things change.|open',
      'action:Action here.',
    ]);
    // The done marker only counts directly after the beat or its description.
    expect(views('## Beat\n\nSome action.\n\n[[beat: done]]\n')[0]).toBe('beat:Beat||open');
  });

  test('US-098-AC3: scene headings by prefix in any case or forced with ".", with summary and storyline', () => {
    const prefixes = ['INT. A', 'EXT. B', 'EST. C', 'INT./EXT. D', 'INT/EXT E', 'I/E F', 'int. g', 'Ext h', 'i/e. j'];
    for (const p of prefixes) {
      expect(views(`Before.\n\n${p}\n\nAfter.\n`)).toEqual(['action:Before.', `scene_heading:${p}`, 'action:After.']);
    }
    expect(views('.ROOFTOP - LATER\n\nWind.\n')).toEqual(['scene_heading:ROOFTOP - LATER', 'action:Wind.']);
    expect(views('.3RD FLOOR\n')).toEqual(['scene_heading:3RD FLOOR']);
    // Not headings: no dot or space after the prefix, forced dot followed by punctuation, no blank line after.
    expect(views('INTERIOR DESIGN is fun.\n')[0]).toBe('action:INTERIOR DESIGN is fun.');
    expect(views('...and then.\n')[0]).toBe('action:...and then.');
    expect(views('Int. kitchen\nShe cooks.\n')[0]).not.toMatch(/^scene_heading/);

    const d = doc('INT. LAUNDROMAT - NIGHT\n\n= Maya waits.\n\n[[storyline: The bag]]\n\nAction.\n');
    const h = d.blocks[0] as ElementBlock;
    expect(h.type).toBe('scene_heading');
    expect(h.summary).toBe('Maya waits.');
    expect(h.storyline).toBe('The bag');
    expect(d.blocks.map(view)).toEqual(['scene_heading:INT. LAUNDROMAT - NIGHT', 'action:Action.']);

    const noSummary = doc('EXT. PARK - DAY\n\n[[storyline: B story]]\n').blocks[0] as ElementBlock;
    expect(noSummary.storyline).toBe('B story');
    expect(noSummary.summary).toBeUndefined();
  });

  test('US-098-AC4: upper-case line before text is a Character; dialog and parentheticals follow until a blank line', () => {
    expect(views('Intro.\n\nMAYA (V.O.)\n(quietly)\nIs this seat taken?\nIt looks taken.\n\nShe sits.\n')).toEqual([
      'action:Intro.',
      'character:MAYA (V.O.)',
      'parenthetical:(quietly)',
      'dialog:Is this seat taken?',
      'dialog:It looks taken.',
      'action:She sits.',
    ]);
    expect(views('@McCLANE\nYippee.\n')).toEqual(['character:McCLANE', 'dialog:Yippee.']);
    // An upper-case line with nothing after it is not a Character.
    expect(views('BANG.\n\nThe door opens.\n')[0]).toBe('action:BANG.');
  });

  test('US-098-AC5: an upper-case line ending in TO: or a ">" line is a Transition; "> x <" is not', () => {
    expect(views('Action.\n\nCUT TO:\n\nMore.\n')).toEqual(['action:Action.', 'transition:CUT TO:', 'action:More.']);
    expect(views('> FADE OUT.\n')).toEqual(['transition:FADE OUT.']);
    expect(views('Smash cut to:\n')).toEqual(['action:Smash cut to:']);
    expect(views('> THE END <\n')[0]).toMatch(/^raw:/);
  });

  test('US-098-AC6: other paragraphs are Action; "!" forces Action; [[shot]] and [[text]] markers', () => {
    expect(views('!CUT TO:\n\n!INT. NOT A HEADING\n\nShe runs.\nHe follows.\n')).toEqual([
      'action:CUT TO:',
      'action:INT. NOT A HEADING',
      'action:She runs.\nHe follows.',
    ]);
    expect(views('CLOSE ON THE KNIFE [[shot]]\n\nChapter one [[text]]\n')).toEqual([
      'shot:CLOSE ON THE KNIFE',
      'text:Chapter one',
    ]);
  });

  test('US-098-AC7: bold, italic, bold italic, and underline become emphasis; escaped markers stay literal', () => {
    const [el = action('')] = elements('A **bold** and *italic* and ***both*** and _under_ word.\n');
    expect(el.spans).toEqual([
      { text: 'A ' },
      { text: 'bold', bold: true },
      { text: ' and ' },
      { text: 'italic', italic: true },
      { text: ' and ' },
      { text: 'both', bold: true, italic: true },
      { text: ' and ' },
      { text: 'under', underline: true },
      { text: ' word.' },
    ]);
    const [esc = action('')] = elements('Price \\*not italic\\* and \\_plain\\_.\n');
    expect(esc.spans).toEqual([{ text: 'Price *not italic* and _plain_.' }]);
    const [unmatched = action('')] = elements('Two * three.\n');
    expect(plainText(unmatched)).toBe('Two * three.');
  });

  test('US-098-AC8: a final "/* page-one" block supplies paper and scratchpad; other comments are kept raw', () => {
    const d = doc(fixtureText('late-shift.fountain'));
    expect(d.paper).toBe('letter');
    expect(d.scratchpad).toBe(
      'What\'s in the bag? Decide before scene 4.\nCut line: "You\'re always eleven-ish." Maybe move to the bus.',
    );
    expect(d.blocks.some((b) => b.kind === 'raw' && b.text.includes('page-one'))).toBe(false);

    const a4 = doc('Action.\n\n/* page-one\npaper: a4\nscratchpad:\nend *\\/ here\n*/\n');
    expect(a4.paper).toBe('a4');
    expect(a4.scratchpad).toBe('end */ here');

    const other = doc('Action.\n\n/* just a comment */\n\nMore.\n');
    expect(other.blocks.map(view)).toEqual(['action:Action.', 'raw:comment:/* just a comment */', 'action:More.']);
    expect(other.paper).toBeNull();
    expect(other.diagnostics).toEqual([{ line: 3, reason: 'comment' }]);
  });

  test('US-098-AC9: unsupported features are kept as raw blocks with a file note giving line and reason', () => {
    const text = [
      'INT. ROOM - DAY', // 1
      '',
      'BRICK', // 3
      'Hello.',
      '',
      'STEEL ^', // 6
      'Hi.',
      '',
      '~Sing a song', // 9
      '',
      '> CENTRED <', // 11
      '',
      '===', // 13
      '',
      'INT. HALL - NIGHT #12#', // 15
      '',
      '### Sequence', // 17
      '',
      'Action.', // 19
      '',
      '= Loose synopsis', // 21
      '',
      '[[Loose note]]', // 23
      '',
    ].join('\n');
    const d = doc(text);
    const raws = d.blocks.filter((b) => b.kind === 'raw');
    expect(raws.map((b) => (b.kind === 'raw' ? b.text : ''))).toEqual([
      'STEEL ^\nHi.',
      '~Sing a song',
      '> CENTRED <',
      '===',
      'INT. HALL - NIGHT #12#',
      '### Sequence',
      '= Loose synopsis',
      '[[Loose note]]',
    ]);
    expect(d.diagnostics).toEqual([
      { line: 6, reason: 'dual dialogue' },
      { line: 9, reason: 'lyrics' },
      { line: 11, reason: 'centred text' },
      { line: 13, reason: 'forced page break' },
      { line: 15, reason: 'scene number' },
      { line: 17, reason: 'section level 3 or deeper' },
      { line: 21, reason: 'synopsis not after a beat or scene heading' },
      { line: 23, reason: 'note not after a beat or scene heading' },
    ]);
    // messy-ai: dual dialogue, centred line, and stray note are kept as raw blocks.
    const messy = doc(fixtureText('messy-ai.fountain'));
    expect(messy.diagnostics.map((n) => n.reason)).toEqual(
      expect.arrayContaining(['dual dialogue', 'centred text', 'note not after a beat or scene heading']),
    );
  });

  test('US-098-AC10: a short mixed-case line before text is Action with a "possible character name" note', () => {
    const d = doc('Intro.\n\nMaya\nIs this seat taken?\n\nThe rain falls\nall night long.\n');
    expect(d.blocks.map(view)).toEqual([
      'action:Intro.',
      'action:Maya\nIs this seat taken?',
      'action:The rain falls\nall night long.',
    ]);
    expect(d.diagnostics).toEqual([{ line: 3, reason: 'possible character name not in capitals' }]);

    const messy = doc(fixtureText('messy-ai.fountain'));
    const notes = messy.diagnostics.filter((n) => n.reason === 'possible character name not in capitals');
    expect(notes.map((n) => n.line)).toEqual([8, 31]);
    expect(messy.eol).toBe('\r\n');
  });

  test('US-098-AC11: reading never throws and always returns a document; invalid UTF-8 is an encoding error', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 400 }), (s) => {
        const r = read(s);
        expect(isEncodingError(r)).toBe(false);
      }),
      { seed: 98011, numRuns: 1000 },
    );
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom('INT. A', 'BOB', '(x)', 'Hi.', '', '', '> X', '> Y <', '# A', '## B', '= s', '[[n]]', '/*', '*/', '~l', '^', '!', '@', '.', '**a', '_b_', '\\', '\r', 'Title: T', '  c'), { maxLength: 40 })
          .map((ls) => ls.join('\n')),
        (s) => {
          expect(isEncodingError(read(s))).toBe(false);
        },
      ),
      { seed: 98012, numRuns: 1000 },
    );
    for (const s of ['', '\n\n\n', '   \n\t\n', 'INT. A\r\n\r\nBOB\r\nHi.\r\n']) {
      const r = read(s);
      expect(isEncodingError(r)).toBe(false);
    }
    expect(doc('').blocks).toEqual([]);
    expect(doc('\n\n\n').blocks).toEqual([]);
    const crlf = doc('INT. A\r\n\r\nBOB\r\nHi.\r\n');
    expect(crlf.eol).toBe('\r\n');
    expect(crlf.blocks.map(view)).toEqual(['scene_heading:INT. A', 'character:BOB', 'dialog:Hi.']);

    const bad = read(new Uint8Array([0x41, 0x42, 0xff, 0x43]));
    expect(bad).toEqual(expect.objectContaining({ kind: 'encoding_error', offset: 2 }));
    const truncated = read(new Uint8Array([0x41, 0xe2, 0x82]));
    expect(truncated).toEqual(expect.objectContaining({ kind: 'encoding_error', offset: 1 }));
    expect(doc(new TextEncoder().encode('INT. CAFÉ - DAY\n')).blocks.map(view)).toEqual(['scene_heading:INT. CAFÉ - DAY']);
  });
});
