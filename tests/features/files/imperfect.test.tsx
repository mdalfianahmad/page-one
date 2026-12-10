// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { TextSelection } from 'prosemirror-state';
import { fixtureText } from '../../support/fixtures';
import { advance, editor, launch, logText, noticeTexts, settle } from './support';

afterEach(cleanup);

const MESSY = '/w/messy-ai.fountain';
const messy = fixtureText('messy-ai.fountain');

async function openMessy() {
  const app = await launch({ before: (p) => p.fs.putScript(MESSY, messy) });
  await act(async () => app.platform.window.drop(MESSY));
  await settle();
  return app;
}

/** Replaces the text of the first editor line that contains `find`, as typing would. */
async function editLine(find: string, replace: string) {
  await act(async () => {
    const v = editor().view;
    let at = -1;
    v.state.doc.forEach((n, off) => { if (at < 0 && n.textContent.includes(find)) at = off; });
    const node = v.state.doc.nodeAt(at)!;
    const from = at + 1 + node.textContent.indexOf(find);
    v.dispatch(v.state.tr.insertText(replace, from, from + find.length));
  });
}

const notesButton = () => within(document.querySelector('footer.statusbar') as HTMLElement).queryByRole('button', { name: /^File notes/ });
const noteItems = () => within(screen.getByRole('list', { name: 'File notes' })).getAllByRole('button').map((b) => b.textContent);

test('US-012-AC1: messy-ai.fountain opens without an error dialog', async () => {
  const app = await openMessy();
  expect(editor().model().blocks.length).toBeGreaterThan(5);
  expect(document.querySelector('dialog, [role="dialog"], [role="alertdialog"], [aria-modal]')).toBeNull();
  expect(app.ctx.notices.list().filter((n) => n.tone === 'error')).toEqual([]);
});

test('US-012-AC2: a mixed-case name line and its dialogue open as Action and are listed in File notes with the line number', async () => {
  await openMessy();
  const maya = editor().model().blocks.find((b) => b.kind === 'element' && b.spans.some((s) => s.text.startsWith('Maya')));
  expect(maya).toMatchObject({ kind: 'element', type: 'action', spans: [{ text: 'Maya\nIs this seat taken?' }] });
  fireEvent.click(notesButton()!);
  expect(noteItems()).toContain('Line 8: possible character name not in capitals');
  expect(noteItems()).toContain('Line 31: possible character name not in capitals');
});

test('US-012-AC3: dual dialogue and centred lines show as plain lines, are listed, and are written back byte-for-byte after another edit', async () => {
  const app = await openMessy();
  const shown = editor().view.dom.textContent!;
  expect(shown).toContain('DEV ^');
  expect(shown).toContain('> THE END OF THE BEGINNING <');
  fireEvent.click(notesButton()!);
  expect(noteItems()).toEqual(expect.arrayContaining(['Line 22: dual dialogue', 'Line 25: centred text']));
  await editLine('Neon buzzes.', 'Neon hums.');
  await advance(app.platform, 1_000);
  const before = messy.split('\r\n');
  const after = app.platform.fs.textOf(MESSY)!.split('\r\n');
  expect(after).toHaveLength(before.length);
  const changed = before.map((l, i) => (l === after[i] ? null : i + 1)).filter((x) => x !== null);
  expect(changed).toEqual([6]);
  expect(after[21]).toBe('DEV ^');
  expect(after[24]).toBe('> THE END OF THE BEGINNING <');
});

test('US-012-AC4: CRLF line endings are preserved on save', async () => {
  const app = await openMessy();
  await editLine('Neon buzzes.', 'Neon hums.');
  await editLine('Some mornings', 'Most mornings');
  await advance(app.platform, 1_000);
  const saved = app.platform.fs.textOf(MESSY)!;
  expect(saved).not.toBe(messy);
  expect(saved).toContain('Most mornings arrive');
  expect(saved.match(/(?<!\r)\n/g)).toBeNull();
});

test('US-012-AC5: a file that is not valid UTF-8 opens read-only with a message naming the encoding problem', async () => {
  const path = '/w/latin1.fountain';
  const bytes = new Uint8Array([...new TextEncoder().encode('INT. CAF'), 0xc9, ...new TextEncoder().encode(' - DAY\n\nHello.\n')]);
  const app = await launch({ before: (p) => p.fs.putScript(path, '') });
  vi.spyOn(app.platform.fs, 'read').mockResolvedValue(bytes);
  await act(async () => app.platform.window.drop(path));
  await settle();
  const text = noticeTexts(app.ctx).join('\n');
  expect(text).toContain(path);
  expect(text).toMatch(/not valid UTF-8/);
  expect(text).toMatch(/byte 8/);
  expect(text).toMatch(/read-only/);
  expect(await logText(app.platform)).toContain(`area=fs error="encoding ${path}: `);
  const v = editor().view;
  expect(v.editable).toBe(false);
  expect(v.dom.textContent).toContain('Hello.');
  await act(async () => v.dispatch(v.state.tr.insertText('x', 1)));
  await advance(app.platform, 30_000);
  expect(app.writes).not.toHaveBeenCalled();
  expect(app.platform.fs.textOf(path)).toBe('');
});

test('US-012-AC6: the status bar indicator shows the note count, opens File notes, and choosing a note scrolls to its line; hidden with zero notes', async () => {
  const scrolled: Element[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this); });
  await openMessy();
  expect(notesButton()!.textContent).toContain('5');
  fireEvent.click(notesButton()!);
  expect(noteItems()).toEqual([
    'Line 8: possible character name not in capitals',
    'Line 22: dual dialogue',
    'Line 25: centred text',
    'Line 27: note not after a beat or scene heading',
    'Line 31: possible character name not in capitals',
  ]);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Line 25: centred text' })));
  expect(scrolled.at(-1)!.textContent).toContain('> THE END OF THE BEGINNING <');
  const sel = editor().view.state.selection;
  expect((editor().view.state.doc.nodeAt(sel.from)!.attrs.block as { text: string }).text).toContain('THE END OF THE BEGINNING');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Line 31: possible character name not in capitals' })));
  expect(scrolled.at(-1)!.textContent).toContain('rosa (v.o.)');
  expect(editor().view.state.selection).toBeInstanceOf(TextSelection);
  expect(editor().view.state.selection.$from.parent.textContent).toContain('rosa (v.o.)');
  cleanup();
  const late = await launch({ before: (p) => p.fs.putScript('/w/late.fountain', fixtureText('late-shift.fountain')) });
  await act(async () => late.platform.window.drop('/w/late.fountain'));
  await settle();
  expect(notesButton()).toBeNull();
});
