// US-053-AC1: "Write this beat" shows the Script view and starts a scene in the beat there.
import { flushSync } from 'react-dom';
import type { AppContext } from '../../app/types';
import type { BlockId } from '../../core/model';
import { activeEditor } from '../editor';
import { filesFor } from '../files/controller';
import { startScene } from './ops';

/** The top bar's view switcher button for a view (the app keeps which view is shown). */
const switcherButton = (label: string): HTMLButtonElement | null =>
  [...document.querySelectorAll<HTMLButtonElement>('.switcher button')].find((b) => b.textContent === label) ?? null;

export function writeThisBeat(ctx: AppContext, beatId: BlockId): void {
  const script = switcherButton('Script');
  if (!script) return;
  // Shows the Script view now, so its editor exists when this returns.
  flushSync(() => script.click());
  const editor = activeEditor();
  if (!editor) return;
  filesFor(ctx).attach(editor); // the open script, before anything is typed
  startScene(editor.view, beatId);
}
