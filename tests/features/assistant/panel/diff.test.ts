// US-105-AC1: the body preview is a line diff; every changed line carries a text prefix, not colour alone.
import { describe, expect, test } from 'vitest';
import { diffLines, prefixed } from '../../../../src/features/assistant/panel/diff';

describe('US-105-AC1 line diff', () => {
  test('US-105-AC1: a replaced body gives kept lines, then removed lines marked "− ", then added lines marked "+ "', () => {
    const before = 'INT. LAUNDROMAT - NIGHT\n\nRows of machines hum.\n\nMAYA\nLate again.\n';
    const after = 'INT. LAUNDROMAT - NIGHT\n\nMaya counts the pages twice.\n\nMAYA\nLate again.\n';
    expect(diffLines(before, after)).toEqual([
      { op: 'same', text: 'INT. LAUNDROMAT - NIGHT' },
      { op: 'same', text: '' },
      { op: 'del', text: 'Rows of machines hum.' },
      { op: 'add', text: 'Maya counts the pages twice.' },
      { op: 'same', text: '' },
      { op: 'same', text: 'MAYA' },
      { op: 'same', text: 'Late again.' },
    ]);
    expect(diffLines(before, after).map(prefixed)).toEqual([
      '  INT. LAUNDROMAT - NIGHT',
      '  ',
      '− Rows of machines hum.',
      '+ Maya counts the pages twice.',
      '  ',
      '  MAYA',
      '  Late again.',
    ]);
  });

  test('US-105-AC1: an empty before gives only added lines; an emptied body gives only removed lines; CRLF is split like LF', () => {
    expect(diffLines('', 'A\nB\n')).toEqual([
      { op: 'add', text: 'A' },
      { op: 'add', text: 'B' },
    ]);
    expect(diffLines('A\r\nB\r\n', '')).toEqual([
      { op: 'del', text: 'A' },
      { op: 'del', text: 'B' },
    ]);
    expect(diffLines('same', 'same')).toEqual([{ op: 'same', text: 'same' }]);
  });
});
