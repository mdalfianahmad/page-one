// Shared setup for the focus mode tests: the real App on the fake drivers, with a script open.
import { act, fireEvent, screen } from '@testing-library/react';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform, type FakePlatform } from '../../../src/platform/fake';
import { editor, launch, settle } from '../files/support';

export const PATH = '/w/Focus.fountain';
export const SCRIPT = 'INT. DINER - NIGHT\n\nMaya waits.\n\nMAYA\nWhere is he?\n';

export async function openScript(platform: FakePlatform = createFakePlatform(), text = SCRIPT) {
  platform.fs.putScript(PATH, text);
  const app = await launch({ platform });
  await act(async () => filesFor(app.ctx).openPath(PATH));
  await settle();
  return app;
}

export const focusOn = () => document.documentElement.dataset.focus === 'on';
export const bar = () => screen.queryByRole('region', { name: 'Focus bar' });

/** A key pressed in the editor, as the keyboard sends it (keydown on the editor's element). */
export async function key(k: string, mods: { mod?: boolean; shift?: boolean } = {}): Promise<boolean> {
  let handled = false;
  await act(async () => {
    handled = !fireEvent.keyDown(editor().view.dom, { key: k, ctrlKey: !!mods.mod, shiftKey: !!mods.shift, bubbles: true, cancelable: true });
  });
  await settle();
  return handled;
}

export async function click(name: string): Promise<void> {
  await act(async () => fireEvent.click(screen.getByRole('button', { name })));
  await settle();
}
