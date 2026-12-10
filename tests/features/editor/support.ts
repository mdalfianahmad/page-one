// Helpers for driving the real editor (keymap, input handlers, paste) in jsdom.
import { TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import type { Doc, ElementBlock, ElementType } from '../../../src/core/model';
import { doc, element } from '../../../src/core/model';
import { createEditorState } from '../../../src/features/editor/state';
import { toModel } from '../../../src/features/editor/mapping';

// jsdom has no layout; ProseMirror only needs these to exist when it scrolls the selection into view.
const proto = (globalThis as unknown as { Range?: { prototype: Record<string, unknown> } }).Range?.prototype;
if (proto && !proto.getClientRects) {
  proto.getClientRects = () => [];
  proto.getBoundingClientRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
}
if (typeof Element !== 'undefined') {
  const ep = Element.prototype as unknown as Record<string, unknown>;
  ep.getClientRects ??= () => [];
  ep.scrollIntoView ??= () => {};
}

// jsdom has no ClipboardEvent; ProseMirror's pasteText/pasteHTML create one.
const g = globalThis as unknown as Record<string, unknown>;
if (typeof g.Event === 'function' && !g.ClipboardEvent) {
  g.ClipboardEvent = class extends (g.Event as typeof Event) {
    clipboardData = null;
  };
}

export type Line = [ElementType, string];

export function mkView(input: Doc | Line[], at?: { line: number; offset?: number }): EditorView {
  const model = Array.isArray(input) ? doc(...input.map(([t, s]) => element(t, s))) : input;
  const mount = document.createElement('div');
  document.body.append(mount);
  const view = new EditorView(mount, { state: createEditorState(model) });
  if (at) place(view, at.line, at.offset);
  return view;
}

/** Puts the cursor in line `line` at `offset` (default: end of line). */
export function place(view: EditorView, line: number, offset?: number): void {
  let pos = 0;
  for (let i = 0; i < line; i++) pos += view.state.doc.child(i).nodeSize;
  const node = view.state.doc.child(line);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + 1 + (offset ?? node.content.size))));
}

export function selectLines(view: EditorView, from: number, to: number): void {
  let a = 0;
  for (let i = 0; i < from; i++) a += view.state.doc.child(i).nodeSize;
  let b = 0;
  for (let i = 0; i <= to; i++) b += view.state.doc.child(i).nodeSize;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, a + 1, b - 1)));
}

export function selectText(view: EditorView, line: number, from: number, to: number): void {
  let pos = 0;
  for (let i = 0; i < line; i++) pos += view.state.doc.child(i).nodeSize;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + 1 + from, pos + 1 + to)));
}

/** Presses a key through the editor's key handling, exactly as a keydown would. Returns whether it was handled. */
export function press(view: EditorView, key: string, mods: { shift?: boolean; mod?: boolean } = {}): boolean {
  const ev = new KeyboardEvent('keydown', { key, shiftKey: !!mods.shift, ctrlKey: !!mods.mod, bubbles: true, cancelable: true });
  return !!view.someProp('handleKeyDown', (f) => f(view, ev));
}

/** Types text one character at a time through the editor's input handlers. */
export function typeText(view: EditorView, text: string): void {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
    if (!handled) view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}

export const lines = (view: EditorView): Line[] => {
  const out: Line[] = [];
  view.state.doc.forEach((n) => out.push([n.attrs.type as ElementType, n.textContent]));
  return out;
};

export const cursor = (view: EditorView) => {
  const $h = view.state.selection.$head;
  return { line: $h.index(0), offset: $h.parentOffset };
};

export const model = (view: EditorView, base?: Doc) => toModel(view.state.doc, base ?? doc());

export function copyHtml(view: EditorView): string {
  return view.serializeForClipboard(view.state.selection.content()).dom.innerHTML;
}

export const elements = (d: Doc) => d.blocks.filter((b): b is ElementBlock => b.kind === 'element');
