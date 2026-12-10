import { expect, test } from 'vitest';
import { act, action, beat, character, dialog, doc, heading, parenthetical, raw, transition } from '../../../src/core/model';
import { formatPlainText } from '../../../src/features/export';

const LONG_ACTION = 'Maya stacks the clean cups one by one, counting them under her breath, then stops when the door opens.';
const LONG_DIALOG = 'I told you the coffee machine was broken before you ever came in here tonight.';

test('US-081-AC1: the text file indents each element with spaces to its column and wraps at its characters per line', () => {
  const d = doc(
    heading('INT. DINER - NIGHT'),
    action(LONG_ACTION),
    character('MAYA'),
    parenthetical('(quietly)'),
    dialog(LONG_DIALOG),
    transition('CUT TO:'),
  );
  const lines = formatPlainText(d, { paper: 'letter', eol: '\n' }).split('\n');
  expect(lines).toEqual([
    `${' '.repeat(15)}INT. DINER - NIGHT`,
    '',
    `${' '.repeat(15)}Maya stacks the clean cups one by one, counting them under`,
    `${' '.repeat(15)}her breath, then stops when the door opens.`,
    '',
    `${' '.repeat(35)}MAYA`,
    `${' '.repeat(30)}(quietly)`,
    `${' '.repeat(25)}I told you the coffee machine was`,
    `${' '.repeat(25)}broken before you ever came in here`,
    `${' '.repeat(25)}tonight.`,
    '',
    `${' '.repeat(68)}CUT TO:`,
    '',
  ]);
});

test('US-081-AC2: no Fountain markers, notes, beats, or scratchpad text appear in the text file', () => {
  const d = doc(
    { scratchpad: 'SCRATCH idea', titlePage: [{ key: 'Title', value: 'LATE SHIFT' }] },
    act('ACT ONE'),
    beat('Once upon a time', { description: 'BEATDESC' }),
    heading('INT. DINER - NIGHT', { summary: 'SUMMARY text', storyline: 'Maya' }),
    action([{ text: 'Maya ' }, { text: 'really', bold: true }, { text: ' ' }, { text: 'waits', italic: true, underline: true }, { text: '.' }]),
    raw('[[NOTE to self]]', 'note'),
    character('MAYA'),
    dialog([{ text: 'Coffee', underline: true }, { text: '.' }]),
  );
  const text = formatPlainText(d, { paper: 'letter', eol: '\n' });
  expect(text).toContain('Maya really waits.');
  expect(text).toContain('Coffee.');
  for (const s of ['*', '_', '[[', ']]', '/*', '#', '=', '~', 'NOTE', 'Once upon', 'BEATDESC', 'ACT ONE', 'SCRATCH', 'SUMMARY', 'LATE SHIFT'])
    expect(text, s).not.toContain(s);
});
