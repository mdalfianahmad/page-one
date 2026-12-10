// Shared setup for the outside-change tests: the real App on the fake drivers, a script open in the
// editor, and a call log of every file write that also records what the editor showed at that moment.
import { act } from '@testing-library/react';
import type { FileEvent } from '../../../src/platform/types';
import { fixtureText } from '../../support/fixtures';
import { advance, editor, editorLines, launch, placeAtEnd, settle } from '../files/support';

export { advance, editor, editorLines, launch, placeAtEnd, settle };
export { logText, noticeTexts, typeText } from '../files/support';

export const A = '/w/late-shift.fountain';
export const LATE = fixtureText('late-shift.fountain');

/** The fixture with a new scene added by an outside tool after the last beat. */
export const NEW_SCENE = 'INT. ROOF - DAWN\n\nMaya reads page one aloud to nobody.\n\n';
export const withScene = (text: string) => text.replace('## And ever since then\n\n', `## And ever since then\n\n${NEW_SCENE}`);

export interface Call {
  op: 'writeAtomic' | 'snapshot' | 'writeSibling';
  path: string;
  text: string;
  /** The editor's text when the call was made. */
  editorText: string;
}

const editorText = () => editorLines().map(([, t]) => t).join('\n');

/** Opens late-shift (or `text`) by dropping it on the window, and records every write in `calls`. */
export async function openScript(text = LATE, path = A) {
  const watchers: ((e: FileEvent) => void)[] = [];
  let realWrite: (p: string, t: string) => Promise<void> = async () => undefined;
  const app = await launch({
    before: (p) => {
      p.fs.putScript(path, text);
      realWrite = p.fs.writeAtomic.bind(p.fs);
      const realWatch = p.fs.watch.bind(p.fs);
      p.fs.watch = async (wp, cb) => {
        watchers.push(cb);
        return realWatch(wp, cb);
      };
    },
  });
  await act(async () => app.platform.window.drop(path));
  await settle();
  const calls: Call[] = [];
  const fs = app.platform.fs;
  app.writes.mockImplementation(async (p: string, t: string) => {
    calls.push({ op: 'writeAtomic', path: p, text: t, editorText: editorText() });
    return realWrite(p, t);
  });
  const realSnap = fs.snapshots.write.bind(fs.snapshots);
  fs.snapshots.write = async (p, seq, t) => {
    calls.push({ op: 'snapshot', path: p, text: t, editorText: editorText() });
    return realSnap(p, seq, t);
  };
  const realSibling = fs.writeSibling.bind(fs);
  fs.writeSibling = async (p, name, t) => {
    calls.push({ op: 'writeSibling', path: name, text: t, editorText: editorText() });
    return realSibling(p, name, t);
  };
  /** Fires a raw watcher event, as the native watcher would. */
  const emit = (kind: FileEvent['kind']) => watchers.forEach((cb) => cb({ path, kind }));
  return { ...app, calls, editorText, emit };
}

/** An outside tool writes the file; the app settles (150 ms) and re-reads (50 ms). */
export async function outsideWrite(app: Awaited<ReturnType<typeof openScript>>, text: string, path = A) {
  await act(async () => app.platform.fs.outsideWrite(path, text));
  await settle();
  await advance(app.platform, 150);
  await advance(app.platform, 50);
}

/** The editor's line index of the first line with this text. */
export const lineOf = (text: string) => editorLines().findIndex(([, t]) => t === text);

/** The block id of every line, in order. */
export const lineIds = () => {
  const ids: string[] = [];
  editor().view.state.doc.forEach((n) => ids.push((n.attrs.id ?? (n.attrs.block as { id: string } | null)?.id) as string));
  return ids;
};

/** The id of the line holding the cursor. */
export const cursorId = () => {
  const v = editor().view;
  const n = v.state.doc.child(v.state.selection.$head.index(0));
  return (n.attrs.id ?? (n.attrs.block as { id: string } | null)?.id) as string;
};
