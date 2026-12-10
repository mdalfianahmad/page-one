// @vitest-environment jsdom
// US-053: start writing straight from an empty beat.
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { advance, editor, editorLines, typeText } from '../files/support';
import { cardHeadings, click, header, late, openOutline, PATH, row, switchTo } from './support';

afterEach(cleanup);

const writeBeat = (n: number) => click(within(row(`Beat ${n}`)).getByRole('button', { name: 'Write this beat' }));
const nodeLabel = (i: number) => {
  const n = editor().view.state.doc.child(i);
  return n.type.name === 'opaque' ? `beat:${(n.attrs.block as { title: string }).title}` : `${n.attrs.type as string}:${n.textContent}`;
};

test('US-053-AC1: "Write this beat" on beat 2 makes an empty Scene Heading after beat 2 and before beat 3, shows Script, and puts the cursor in it', async () => {
  await openOutline();
  await writeBeat(2);
  expect(screen.queryByRole('region', { name: 'Outline' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Script' })).toBeTruthy();
  const $h = editor().view.state.selection.$head;
  const at = $h.index(0);
  expect(nodeLabel(at)).toBe('scene_heading:');
  // Beat 2's description is part of its beat line; the heading comes straight after it and before beat 3.
  expect(nodeLabel(at - 1)).toBe('beat:Every day');
  expect(nodeLabel(at + 1)).toBe('beat:Until one day');
  expect($h.parentOffset).toBe(0);
  expect(document.activeElement).toBe(editor().view.dom);
});

test('US-053-AC2: the header count becomes "1 of 7" only once the heading has text', async () => {
  await openOutline();
  await writeBeat(2);
  await switchTo('Outline');
  expect(header()).toBe('2 of 7 beats have no scenes yet');
  await writeBeat(2);
  await typeText('INT. ROOF - NIGHT');
  await switchTo('Outline');
  expect(header()).toBe('1 of 7 beats have no scenes yet');
  expect(cardHeadings(row('Beat 2'))).toEqual(['INT. ROOF - NIGHT']);
});

test('US-053-AC3: leaving the heading empty and switching away removes it', async () => {
  const app = await openOutline();
  const lines = () => editorLines().filter(([type, text]) => type === 'scene_heading' && text === '');
  await writeBeat(7);
  expect(lines()).toHaveLength(1);
  await switchTo('Title Page');
  await switchTo('Script');
  await switchTo('Outline'); // the Outline's editor is handed the open script
  expect(lines()).toHaveLength(0);
  await switchTo('Script');
  await click(screen.getByRole('textbox', { name: 'Script' })); // the writer clicks into the page
  expect(lines()).toHaveLength(0);
  await advance(app.platform, SAVE_DEBOUNCE_MS);
  expect(app.writes).not.toHaveBeenCalled();
  expect(app.platform.fs.textOf(PATH)).toBe(late);
});
