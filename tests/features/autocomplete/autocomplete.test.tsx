// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { fixtureText } from '../../support/fixtures';
import { cursorLine, editor, lineIndex, lineTexts, openScript, placeAtEnd, press, suggestions, typeChars } from './support';

afterEach(cleanup);

const late = fixtureText('late-shift.fountain');

/** Opens a new line of `type` after the line holding `after`, through the editor's own keys. */
async function newLine(after: string, type: 'character' | 'scene_heading' | 'transition'): Promise<void> {
  placeAtEnd(lineIndex(after));
  await press('Enter');
  const now = cursorLine().type;
  // From Action: Enter gives Action; Enter on the empty line gives Scene Heading; Tab gives Character.
  if (type === 'scene_heading' && now === 'action') await press('Enter');
  if (type === 'character' && now === 'action') await press('Tab');
  if (type === 'transition') {
    const { setElement } = await import('../../../src/features/editor');
    const v = editor().view;
    setElement('transition')(v.state, v.dispatch);
  }
  expect(cursorLine()).toMatchObject({ type, text: '' });
}

test('US-025-AC1: in late-shift, typing M on a Character line offers MAYA; Enter accepts it and moves to Dialog', async () => {
  await openScript(late);
  await newLine('You said eleven.', 'character');
  const before = lineTexts().length;
  await typeChars('M');
  expect(suggestions()).toEqual(['MAYA']);

  expect(await press('Enter')).toBe(true);
  // One new line only: the accepted name, then an empty Dialog line holding the cursor (one transition, not two).
  const lines = lineTexts();
  expect(lines.length).toBe(before + 1);
  const at = cursorLine();
  expect(lines[at.index - 1]).toEqual(['character', 'MAYA']);
  expect(at).toMatchObject({ type: 'dialog', text: '' });
  expect(suggestions()).toEqual([]);
});

test('US-025-AC1: Tab on an open list accepts the name and does not change the element', async () => {
  await openScript(late);
  await newLine('You said eleven.', 'character');
  await typeChars('D');
  expect(suggestions()).toEqual(['DEV']);
  const before = lineTexts().length;
  expect(await press('Tab')).toBe(true);
  expect(lineTexts().length).toBe(before);
  expect(cursorLine()).toMatchObject({ type: 'character', text: 'DEV', offset: 3 });
  expect(suggestions()).toEqual([]);
});

test('US-025-AC2: on an empty Scene Heading, typing I offers INT. and INT./EXT.', async () => {
  await openScript('INT. HOUSE - DAY\n\nShe waits.\n');
  await newLine('She waits.', 'scene_heading');
  await typeChars('I');
  expect(suggestions()).toEqual(['INT.', 'INT./EXT.']);
});

test('US-025-AC3: after INT. , typing L offers LAUNDROMAT; after " - " the list offers the times of day used in the script', async () => {
  await openScript(late);
  await newLine('He drops the bag. It clinks.', 'scene_heading');
  await typeChars('INT. L');
  expect(suggestions()).toEqual(['LAUNDROMAT']);
  await typeChars('AUNDROMAT - ');
  const times = suggestions();
  // Every time of day used in late-shift, including DUSK, which is not in the fixed list.
  for (const t of ['NIGHT', 'CONTINUOUS', 'LATER', 'DAY', 'DUSK']) expect(times).toContain(t);
  expect(times.slice(0, 5)).toEqual(['NIGHT', 'CONTINUOUS', 'LATER', 'DAY', 'DUSK']);
});

test('US-025-AC3: accepting a location with Enter completes it and opens the times of day on the same line', async () => {
  await openScript(late);
  await newLine('He drops the bag. It clinks.', 'scene_heading');
  await typeChars('INT. N');
  expect(suggestions()).toEqual(['NIGHT BUS']);
  await press('Enter');
  expect(cursorLine()).toMatchObject({ type: 'scene_heading', text: 'INT. NIGHT BUS - ' });
  expect(suggestions()).toContain('LATER');
  await press('Enter'); // accepts the first time of day, which ends the heading: one Enter transition to Action
  const lines = lineTexts();
  const at = cursorLine();
  expect(lines[at.index - 1]).toEqual(['scene_heading', 'INT. NIGHT BUS - NIGHT']);
  expect(at).toMatchObject({ type: 'action', text: '' });
});

test('US-025-AC4: Esc closes the list and leaves the typed text', async () => {
  await openScript(late);
  await newLine('You said eleven.', 'character');
  await typeChars('M');
  expect(suggestions()).toEqual(['MAYA']);
  expect(await press('Escape')).toBe(true);
  expect(suggestions()).toEqual([]);
  expect(cursorLine()).toMatchObject({ type: 'character', text: 'M', offset: 1 });
  // With the list closed, Esc is left to the rest of the app.
  expect(await press('Escape')).toBe(false);
});

test('US-025-AC5: the list never appears in Action, Dialog, Parenthetical, or Text', async () => {
  await openScript(late);
  const { setElement } = await import('../../../src/features/editor');
  for (const type of ['action', 'dialog', 'parenthetical', 'text'] as const) {
    placeAtEnd(lineIndex('You said eleven.'));
    await press('Enter'); // a new Character line
    const v = editor().view;
    setElement(type)(v.state, v.dispatch);
    expect(cursorLine().type).toBe(type);
    // M matches MAYA, MORNING, MATCH CUT TO: in the other lists; here none may show.
    await typeChars('M');
    expect(suggestions()).toEqual([]);
    await typeChars('A');
    expect(suggestions()).toEqual([]);
  }
});

test('US-025-AC5: the list does appear in Character, Scene Heading, Shot, and Transition', async () => {
  await openScript(`${late}\nCLOSE ON THE BAG [[shot]]\n`);
  await newLine('You said eleven.', 'character');
  await typeChars('M');
  expect(suggestions()).toEqual(['MAYA']);
  await newLine('He drops the bag. It clinks.', 'scene_heading');
  await typeChars('E');
  expect(suggestions()).toEqual(['EXT.', 'EXT./INT.']);
  await newLine('He drops the bag. It clinks.', 'transition');
  await typeChars('C');
  expect(suggestions()).toEqual(['CUT TO:']);
  // Shot: values already used as Shot lines in the script.
  const { setElement } = await import('../../../src/features/editor');
  placeAtEnd(lineIndex('He drops the bag. It clinks.'));
  await press('Enter');
  const v = editor().view;
  setElement('shot')(v.state, v.dispatch);
  expect(cursorLine().type).toBe('shot');
  await typeChars('CL');
  expect(suggestions()).toEqual(['CLOSE ON THE DRY RECTANGLE', 'CLOSE ON THE BAG']);
  await typeChars('OSE ON THE B');
  expect(suggestions()).toEqual(['CLOSE ON THE BAG']);
});

test('US-025-AC6: a partly typed name is not offered after the writer moves to another line', async () => {
  await openScript(late);
  await newLine('You said eleven.', 'character');
  await typeChars('MA');
  placeAtEnd(lineIndex('He drops the bag. It clinks.')); // moves away mid-word, without Enter
  await newLine('That\'s page one?', 'character');
  await typeChars('M');
  expect(suggestions()).toEqual(['MAYA']);

  // A name that exists only as an abandoned partial line is never suggested.
  await newLine('You said eleven.', 'character');
  await typeChars('ZE');
  placeAtEnd(lineIndex('He drops the bag. It clinks.'));
  await newLine('That\'s page one?', 'character');
  await typeChars('Z');
  expect(suggestions()).toEqual([]);
});

test('US-025-AC6: a name completed as a full line (Enter) is offered afterwards', async () => {
  await openScript(late);
  await newLine('You said eleven.', 'character');
  await typeChars('ZED');
  await press('Enter'); // completes the line: Character → Dialog
  expect(cursorLine().type).toBe('dialog');
  await newLine('That\'s page one?', 'character');
  await typeChars('Z');
  expect(suggestions()).toEqual(['ZED']);
});

test('US-025-AC7: the fixed transitions are offered on a Transition line', async () => {
  await openScript('INT. HOUSE - DAY\n\nShe waits.\n');
  const seen: string[] = [];
  for (const first of ['C', 'D', 'S', 'M', 'F']) {
    await newLine('She waits.', 'transition');
    await typeChars(first);
    seen.push(...suggestions());
  }
  expect(seen.sort()).toEqual(['CUT TO:', 'DISSOLVE TO:', 'FADE IN:', 'FADE OUT.', 'FADE TO BLACK.', 'MATCH CUT TO:', 'SMASH CUT TO:'].sort());
});

test('US-025-AC7: the fixed times of day are offered with those already used', async () => {
  await openScript('INT. HOUSE - DUSK\n\nShe waits.\n');
  await newLine('She waits.', 'scene_heading');
  await typeChars('INT. HOUSE - ');
  expect(suggestions()).toEqual(['DUSK', 'DAY', 'NIGHT', 'MORNING', 'EVENING', 'LATER', 'CONTINUOUS']);
  await typeChars('M');
  expect(suggestions()).toEqual(['MORNING']);
});
