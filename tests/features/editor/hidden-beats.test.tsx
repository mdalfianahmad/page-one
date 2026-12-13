// @vitest-environment jsdom
// Owner decision (UI): beats stay in the document and the file but are not shown on the Script canvas.
// The hidden beat block takes no text, cannot be reached by the cursor, and Backspace or Delete beside
// it never removes it by accident.
import { act, cleanup } from '@testing-library/react';
import { TextSelection } from 'prosemirror-state';
import { afterEach, expect, test } from 'vitest';
import { deleteBeat, moveBeat, undo } from '../../../src/features/outline/ops';
import { fixtureText } from '../../support/fixtures';
import { editor, lineIndex, lineTexts, openScript, placeAtEnd, placeAtStart, press, typeChars } from '../autocomplete/support';

afterEach(cleanup);

const late = fixtureText('late-shift.fountain');
const beatTitles = () => {
  const out: string[] = [];
  editor().view.state.doc.forEach((n) => {
    const b = n.attrs.block as { kind?: string; title?: string } | null;
    if (n.type.name === 'opaque' && b?.kind === 'beat') out.push(b.title!);
  });
  return out;
};

test('UI: beats are in the editor document but render with no label on the Script canvas', async () => {
  await openScript(late);
  expect(beatTitles()).toHaveLength(7);
  const dom = editor().view.dom;
  const shown = [...dom.querySelectorAll<HTMLElement>('[data-opaque="beat"]')];
  expect(shown).toHaveLength(7);
  for (const el of shown) {
    expect(el.textContent).toBe('');
    expect(el.hidden).toBe(true);
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.getAttribute('contenteditable')).toBe('false');
  }
  expect(dom.textContent).not.toContain('Once upon a time');
  expect(dom.textContent).not.toContain('Every day');
});

test('UI: Backspace at the start of the line after a hidden beat keeps the beat', async () => {
  await openScript(late);
  const before = lineTexts();
  const titles = beatTitles();
  const i = lineIndex('INT. LAUNDROMAT - NIGHT');
  for (const mod of [false, true]) {
    placeAtStart(i);
    expect(await press('Backspace', { mod })).toBe(true);
    expect(lineTexts()).toEqual(before);
    expect(beatTitles()).toEqual(titles);
  }
});

test('UI: Delete at the end of the line before a hidden beat keeps the beat', async () => {
  await openScript(late);
  const before = lineTexts();
  const titles = beatTitles();
  for (const mod of [false, true]) {
    placeAtEnd(lineIndex('CUT TO:'));
    expect(await press('Delete', { mod })).toBe(true);
    expect(lineTexts()).toEqual(before);
    expect(beatTitles()).toEqual(titles);
  }
});

// ---- Range edits across a hidden beat (review of PR #39): the beat is kept where the range collapsed ----

type BeatInfo = { id: string; title: string; description: string; done: boolean };
const beatsFull = (): BeatInfo[] => {
  const out: BeatInfo[] = [];
  editor().view.state.doc.forEach((n) => {
    const b = n.attrs.block as (BeatInfo & { kind?: string }) | null;
    if (n.type.name === 'opaque' && b?.kind === 'beat') out.push({ id: b.id, title: b.title, description: b.description, done: b.done });
  });
  return out;
};
const lineStart = (index: number) => {
  let pos = 0;
  for (let i = 0; i < index; i++) pos += editor().view.state.doc.child(i).nodeSize;
  return pos + 1;
};
const lineEnd = (index: number) => lineStart(index) + editor().view.state.doc.child(index).content.size;
/** A text selection from `anchor` to `head` (document positions), as a mouse drag or Shift+arrow would make. */
const select = async (anchor: number, head: number) =>
  act(async () => {
    const v = editor().view;
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, anchor, head)));
  });
/** From the end of "CUT TO:" to the start of "EXT. LAUNDROMAT - CONTINUOUS": one line break on the canvas, two hidden beats in the model. */
const acrossTwoBeats = async (backward = false) => {
  const cut = lineIndex('CUT TO:');
  const ext = lineIndex('EXT. LAUNDROMAT - CONTINUOUS');
  expect(ext).toBe(cut + 3);
  await (backward ? select(lineStart(ext), lineEnd(cut)) : select(lineEnd(cut), lineStart(ext)));
};
/** The text lines only (beats left out), as the writer sees them on the canvas. */
const shownLines = () => lineTexts().filter(([t]) => t !== 'opaque');
/** The two lines either side of the two beats, and the beats between them, in order. */
const around = () => {
  const cut = lineTexts().findIndex(([t, x]) => t === 'transition' && x.startsWith('CUT'));
  return lineTexts().slice(cut, cut + 4);
};

async function expectKeptAcross(edit: () => Promise<unknown>, want: { cut: string; ext: string }) {
  await openScript(late);
  const before = beatsFull();
  expect(before).toHaveLength(7);
  await acrossTwoBeats();
  await edit();
  expect(beatsFull()).toEqual(before); // titles, descriptions, done flags and ids all kept
  expect(around()).toEqual([['transition', want.cut], ['opaque', ''], ['opaque', ''], ['scene_heading', want.ext]]);
}

test('UI: Backspace over a selection that crosses hidden beats deletes the text and keeps the beats', async () => {
  await expectKeptAcross(() => press('Backspace'), { cut: 'CUT TO:', ext: 'EXT. LAUNDROMAT - CONTINUOUS' });
  await openScript(late);
  const before = beatsFull();
  // Middle of one line to the middle of the other: the text on both sides goes, the beats stay between.
  await select(lineStart(lineIndex('CUT TO:')) + 3, lineStart(lineIndex('EXT. LAUNDROMAT - CONTINUOUS')) + 5);
  await press('Backspace');
  expect(beatsFull()).toEqual(before);
  expect(around()).toEqual([['transition', 'CUT'], ['opaque', ''], ['opaque', ''], ['scene_heading', 'LAUNDROMAT - CONTINUOUS']]);
});

test('UI: Delete over a selection that crosses hidden beats keeps the beats', async () => {
  await expectKeptAcross(() => press('Delete'), { cut: 'CUT TO:', ext: 'EXT. LAUNDROMAT - CONTINUOUS' });
});

test('UI: typing over a selection that crosses hidden beats keeps the beats, and the typed text stays on the first line', async () => {
  await expectKeptAcross(() => typeChars('x'), { cut: 'CUT TO:X', ext: 'EXT. LAUNDROMAT - CONTINUOUS' });
  expect(editor().view.state.selection.head).toBe(lineEnd(lineIndex('CUT TO:X')));
});

test('UI: Shift+Left from the start of the line after a beat, then Backspace, keeps the beat', async () => {
  await openScript(late);
  const before = beatsFull();
  const lines = shownLines();
  await acrossTwoBeats(true); // what Shift+Left from the start of "EXT. LAUNDROMAT - CONTINUOUS" selects
  await press('Backspace');
  expect(beatsFull()).toEqual(before);
  expect(shownLines()).toEqual(lines);
});

test('UI: cutting a selection that crosses hidden beats keeps the beats', async () => {
  await expectKeptAcross(
    () =>
      act(async () => {
        const ev = new Event('cut', { bubbles: true, cancelable: true });
        Object.defineProperty(ev, 'clipboardData', { value: { clearData() {}, setData() {}, getData: () => '' } });
        editor().view.dom.dispatchEvent(ev);
      }),
    { cut: 'CUT TO:', ext: 'EXT. LAUNDROMAT - CONTINUOUS' },
  );
});

test('UI: pasting over a selection that crosses hidden beats keeps the beats', async () => {
  await expectKeptAcross(() => act(async () => void editor().view.pasteText('pasted')), { cut: 'CUT TO:PASTED', ext: 'EXT. LAUNDROMAT - CONTINUOUS' });
});

test('UI: a range edit that crosses whole lines and beats keeps the beats and every other beat', async () => {
  await openScript(late);
  const before = beatsFull();
  // From the start of "CUT TO:" to the end of "EXT. LAUNDROMAT - CONTINUOUS", whole lines and both beats.
  await select(lineStart(lineIndex('CUT TO:')), lineEnd(lineIndex('EXT. LAUNDROMAT - CONTINUOUS')));
  await press('Backspace');
  expect(beatsFull()).toEqual(before);
});

test('UI: undo after a range edit across hidden beats restores the text in one step', async () => {
  await openScript(late);
  const lines = lineTexts();
  await select(lineStart(lineIndex('CUT TO:')) + 3, lineStart(lineIndex('EXT. LAUNDROMAT - CONTINUOUS')) + 5);
  await press('Backspace');
  expect(lineTexts()).not.toEqual(lines);
  await press('z', { mod: true });
  expect(lineTexts()).toEqual(lines);
  expect(beatTitles()).toHaveLength(7);
});

test('UI: the Outline can still delete and move a beat while the guard is on, and undo brings the beat back', async () => {
  await openScript(late);
  const before = beatsFull();
  const view = editor().view;
  await act(async () => deleteBeat(view, before[2]!.id));
  expect(beatTitles()).toEqual(before.filter((_, i) => i !== 2).map((b) => b.title));
  await act(async () => void undo(view));
  expect(beatsFull()).toEqual(before);
  await act(async () => moveBeat(view, before[2]!.id, -1));
  expect(beatTitles()).toEqual([before[0]!, before[2]!, before[1]!, ...before.slice(3)].map((b) => b.title));
  // Undo and redo of a Script edit that removed text are not blocked either.
  await act(async () => void undo(view));
  expect(beatsFull()).toEqual(before);
});

test('UI: Backspace on an empty line right after a hidden beat does nothing; Delete still removes the empty line', async () => {
  await openScript(late);
  const ext = lineIndex('EXT. LAUNDROMAT - CONTINUOUS');
  // An empty Action line right after the two beats, before the heading.
  await act(async () => {
    const v = editor().view;
    v.dispatch(v.state.tr.insert(lineStart(ext) - 1, v.state.schema.nodes.element!.create({ type: 'action' })));
  });
  const empty = ext;
  expect(lineTexts()[empty]).toEqual(['action', '']);
  expect(lineTexts()[empty - 1]![0]).toBe('opaque');
  const withEmpty = lineTexts();
  placeAtStart(empty);
  expect(await press('Backspace')).toBe(true);
  expect(lineTexts()).toEqual(withEmpty);
  expect(await press('Delete')).toBe(true);
  expect(lineTexts().length).toBe(withEmpty.length - 1);
  expect(beatTitles()).toHaveLength(7);
});

