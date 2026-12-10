// Shared setup for the opening, creating, and saving tests: the real App on the fake drivers.
import { act, render } from '@testing-library/react';
import { TextSelection } from 'prosemirror-state';
import { vi } from 'vitest';
import { App } from '../../../src/app/App';
import { boot } from '../../../src/app/boot';
import { activeEditor } from '../../../src/features/editor';
import { createFakePlatform, type FakePlatform } from '../../../src/platform/fake';

export async function settle(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) await act(async () => void (await new Promise((r) => setImmediate(r))));
}

/** Boots the app on fresh (or given) fake drivers and renders it. `before` runs before boot. */
export async function launch(opts: { platform?: FakePlatform; before?: (p: FakePlatform) => void } = {}) {
  const platform = opts.platform ?? createFakePlatform();
  opts.before?.(platform);
  const writes = vi.spyOn(platform.fs, 'writeAtomic');
  const ctx = await boot(platform);
  const view = render(<App ctx={ctx} />);
  await settle();
  return { platform, ctx, view, writes };
}

export async function advance(p: FakePlatform, ms: number): Promise<void> {
  await act(async () => p.clock.advance(ms));
  await settle();
}

export const editor = () => {
  const e = activeEditor();
  if (!e) throw new Error('no editor on screen');
  return e;
};

/** Types text at the cursor, as a keystroke would (one transaction). */
export async function typeText(text: string): Promise<void> {
  await act(async () => {
    const v = editor().view;
    v.dispatch(v.state.tr.insertText(text));
  });
}

/** Moves the cursor to the end of the block at `index` (counting every line in the editor). */
export function placeAtEnd(index: number): void {
  const v = editor().view;
  let pos = 0;
  for (let i = 0; i < index; i++) pos += v.state.doc.child(i).nodeSize;
  const end = pos + v.state.doc.child(index).nodeSize - 1;
  v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(end))));
}

export const logText = async (p: FakePlatform) => (await p.fs.appData.read('log', 'app.log')) ?? '';
export const noticeTexts = (ctx: { notices: { list(): readonly { text: string }[] } }) => ctx.notices.list().map((n) => n.text);

/** Every line of the editor as [element type or block kind, text]. */
export const editorLines = () => {
  const out: [string, string][] = [];
  editor().view.state.doc.forEach((n) => out.push([n.type.name === 'element' ? (n.attrs.type as string) : 'opaque', n.textContent]));
  return out;
};
