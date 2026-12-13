// Shared setup for the assistant tests: the real App on the fake drivers with late-shift.fountain open,
// and the one "nothing changed" read used before and after every read and suggest call.
import { act } from '@testing-library/react';
import { undoDepth } from 'prosemirror-history';
import { write } from '../../../src/core/fountain';
import { activeEditor } from '../../../src/features/editor';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform } from '../../../src/platform/fake';
import type { AssistantOutcome, AssistantRequest, AssistantToolName } from '../../../src/platform/types';
import { fixtureText } from '../../support/fixtures';
import { advance, launch, settle } from '../files/support';
import '../editor/support'; // jsdom stand-ins for the layout calls ProseMirror makes

export { advance, settle };

export const LATE = fixtureText('late-shift.fountain');
export const PATH = '/w/late-shift.fountain';

export const editor = () => {
  const e = activeEditor();
  if (!e) throw new Error('no editor on screen');
  return e;
};

/** Boots the app and opens `text` at `path` through the files controller. */
export async function openLate(opts: { text?: string | Uint8Array; path?: string; enabled?: boolean } = {}) {
  const path = opts.path ?? PATH;
  const platform = createFakePlatform();
  if (typeof opts.text === 'object') {
    platform.fs.putScript(path, '');
    const bytes = opts.text;
    const realRead = platform.fs.read.bind(platform.fs);
    platform.fs.read = async (p) => (p === path ? bytes : realRead(p));
  } else platform.fs.putScript(path, opts.text ?? LATE);
  if (opts.enabled !== false) {
    await platform.fs.appData.write('settings', 'settings.json', JSON.stringify({ 'assistant.enabled': true }));
  }
  const app = await launch({ platform });
  await act(async () => filesFor(app.ctx).openPath(path));
  await settle();
  return { ...app, path };
}

type App = Awaited<ReturnType<typeof openLate>>;

/** One tool call from a connected assistant, through the fake driver, answered by the webview. */
export async function call(app: App, tool: AssistantToolName, args: AssistantRequest['args'] = {}): Promise<AssistantOutcome> {
  let out: AssistantOutcome | undefined;
  await act(async () => {
    out = await app.platform.assistant.call(tool, args);
  });
  return out!;
}

/** The successful output of a call (throws on an error outcome). */
export async function ok<T = Record<string, unknown>>(app: App, tool: AssistantToolName, args: AssistantRequest['args'] = {}): Promise<T> {
  const o = await call(app, tool, args);
  if (!('ok' in o)) throw new Error(`${tool} failed: ${o.error.code}: ${o.error.message}`);
  return o.ok as T;
}

export const code = (o: AssistantOutcome) => ('error' in o ? o.error.code : 'ok');

/** The same read before and after: the document text, the file, and the undo depth. */
export function state(app: App) {
  const e = activeEditor();
  return {
    doc: e ? write(e.model()) : null,
    file: app.platform.fs.textOf(app.path),
    undo: e ? undoDepth(e.view.state) : null,
  };
}

export const logText = async (app: App) => (await app.platform.fs.appData.read('log', 'app.log')) ?? '';
