// @vitest-environment jsdom
// Owner decision (UI): beats stay in the document and the file but are not shown on the Script canvas.
// The hidden beat block takes no text, cannot be reached by the cursor, and Backspace or Delete beside
// it never removes it by accident.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { fixtureText } from '../../support/fixtures';
import { editor, lineIndex, lineTexts, openScript, placeAtEnd, placeAtStart, press } from '../autocomplete/support';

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

