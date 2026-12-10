// @vitest-environment jsdom
import { AllSelection, TextSelection } from 'prosemirror-state';
import { EditorView, type DecorationSet } from 'prosemirror-view';
import { afterEach, expect, test } from 'vitest';
import { write } from '../../../src/core/fountain';
import { createEditorState, toModel } from '../../../src/features/editor';
import { pagesPlugin } from '../../../src/features/pages';
import { actionsDoc } from './support';
import '../editor/support'; // jsdom stand-ins ProseMirror needs (getClientRects, scrollIntoView)

let view: EditorView | null = null;
afterEach(() => {
  view?.destroy();
  view = null;
  document.body.replaceChildren();
});

function mount(n: number) {
  const model = actionsDoc(n);
  const el = document.createElement('div');
  document.body.append(el);
  view = new EditorView(el, { state: createEditorState(model), plugins: [pagesPlugin({ paper: () => 'letter' })] });
  return { view, model };
}

const markers = (v: EditorView) => [...v.dom.querySelectorAll<HTMLElement>('.page-break')];

test('US-042-AC2: page break markers are decorations, never nodes of the document, and never written to the file', () => {
  const { view: v, model } = mount(60); // 26 + 26 + 8 lines of Action: three pages
  expect(markers(v).map((m) => m.dataset.page)).toEqual(['2', '3']);
  const types = new Set<string>();
  v.state.doc.forEach((n) => types.add(n.type.name));
  expect([...types]).toEqual(['element']);
  expect(v.state.doc.childCount).toBe(60);
  expect(write(toModel(v.state.doc, model))).toBe(write(model));
});

test('US-042-AC2: page break markers cannot be selected: not editable, ignored by the selection, and left out of a select-all', () => {
  const { view: v } = mount(60);
  for (const m of markers(v)) {
    expect(m.getAttribute('contenteditable')).toBe('false');
    expect(m.closest('[contenteditable="false"]')).toBe(m);
  }
  const decos = v.someProp('decorations', (f) => f(v.state)) as DecorationSet;
  const widgets = decos.find().filter((d) => (d as unknown as { type: { toDOM?: unknown } }).type.toDOM);
  expect(widgets.length).toBe(2);
  for (const w of widgets) {
    expect(w.spec.ignoreSelection).toBe(true);
    expect(typeof w.spec.stopEvent).toBe('function');
    expect(w.spec.stopEvent(new Event('mousedown'))).toBe(true);
  }
  v.dispatch(v.state.tr.setSelection(new AllSelection(v.state.doc)));
  const picked: string[] = [];
  v.state.selection.content().content.forEach((n) => picked.push(n.type.name));
  expect(new Set(picked)).toEqual(new Set(['element']));
  expect(picked.length).toBe(60);
});

test('US-042-AC2: page break markers cannot be typed into or deleted: edits at the break change script text only', () => {
  const { view: v } = mount(60);
  // The first line of page 2 is the 27th Action; the cursor at its start sits right after the marker.
  let pos = 0;
  for (let i = 0; i < 26; i++) pos += v.state.doc.child(i).nodeSize;
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 1)));
  v.dispatch(v.state.tr.insertText('X'));
  expect(v.state.doc.child(26).textContent).toBe('XLine 27.');
  expect(markers(v)[0]!.textContent).toContain('2.');
  expect(markers(v)[0]!.textContent).not.toContain('X');
  // Deleting backwards from there removes the typed character, then joins script lines; the marker stays a marker.
  const before = markers(v).length;
  v.dispatch(v.state.tr.delete(pos + 1, pos + 2));
  expect(v.state.doc.child(26).textContent).toBe('Line 27.');
  expect(markers(v).length).toBe(before);
  expect(markers(v)[0]!.dataset.page).toBe('2');
});
