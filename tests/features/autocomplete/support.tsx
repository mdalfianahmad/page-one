// Shared setup for the autocomplete, find, and navigator tests: the real App on the fake drivers,
// with a script opened through the files controller.
import { act, screen } from '@testing-library/react';
import { TextSelection } from 'prosemirror-state';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform } from '../../../src/platform/fake';
import { editor, launch, placeAtEnd, settle } from '../files/support';
import '../editor/support'; // jsdom stand-ins for the layout calls ProseMirror makes

export { editor, placeAtEnd, settle };

export async function openScript(text: string, path = '/w/Script.fountain') {
  const platform = createFakePlatform();
  platform.fs.putScript(path, text);
  const app = await launch({ platform });
  await act(async () => filesFor(app.ctx).openPath(path));
  await settle();
  return app;
}

/** Index of the first line whose text is `text` (every line in the editor counts). */
export function lineIndex(text: string, from = 0): number {
  const d = editor().view.state.doc;
  for (let i = from; i < d.childCount; i++) if (d.child(i).textContent === text) return i;
  throw new Error(`no line ${text}`);
}

/** Puts the cursor at the start of line `index`. */
export function placeAtStart(index: number): void {
  const v = editor().view;
  let pos = 0;
  for (let i = 0; i < index; i++) pos += v.state.doc.child(i).nodeSize;
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + 1)));
}

/** Types characters one keystroke (one transaction) at a time. */
export async function typeChars(text: string): Promise<void> {
  for (const ch of text) {
    await act(async () => {
      const v = editor().view;
      const { from, to } = v.state.selection;
      const handled = v.someProp('handleTextInput', (f) => f(v, from, to, ch, () => v.state.tr.insertText(ch, from, to)));
      if (!handled) v.dispatch(v.state.tr.insertText(ch, from, to));
    });
  }
}

/** Presses a key through the editor's key handling, as a keydown would. Returns whether it was handled. */
export async function press(key: string, mods: { shift?: boolean; mod?: boolean } = {}): Promise<boolean> {
  let handled = false;
  await act(async () => {
    const v = editor().view;
    const ev = new KeyboardEvent('keydown', { key, shiftKey: !!mods.shift, ctrlKey: !!mods.mod, bubbles: true, cancelable: true });
    handled = !!v.someProp('handleKeyDown', (f) => f(v, ev));
  });
  return handled;
}

/** The suggestions on screen, in order; [] when no list is open. */
export function suggestions(): string[] {
  const list = screen.queryByRole('listbox', { name: 'Suggestions' });
  if (!list) return [];
  return [...list.querySelectorAll('[role="option"]')].map((o) => (o.textContent ?? '').trim());
}

/** The cursor's line: [element type, text], and the offset in it. */
export function cursorLine(): { type: string; text: string; index: number; offset: number } {
  const $h = editor().view.state.selection.$head;
  const node = $h.node(1);
  return { type: node.attrs.type as string, text: node.textContent, index: $h.index(0), offset: $h.parentOffset };
}

export const lineTexts = (): [string, string][] => {
  const out: [string, string][] = [];
  editor().view.state.doc.forEach((n) => out.push([n.type.name === 'element' ? (n.attrs.type as string) : 'opaque', n.textContent]));
  return out;
};
