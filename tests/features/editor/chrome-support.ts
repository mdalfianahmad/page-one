import type { Doc } from '../../../src/core/model';
import { createScriptEditor } from '../../../src/features/editor/editor';
import { hintText } from '../../../src/features/editor/chrome';

export function mkEditor(model: Doc | null) {
  const toolbar = document.createElement('div');
  const hints = document.createElement('div');
  const mount = document.createElement('div');
  document.body.append(toolbar, mount, hints);
  const editor = createScriptEditor(mount, { toolbar, hints }, model);
  const button = (label: string) => [...toolbar.querySelectorAll('button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label)!;
  const pressed = () => [...toolbar.querySelectorAll('.el-button[aria-pressed="true"]')].map((b) => b.textContent);
  return { editor, view: editor.view, toolbar, hints, button, pressed, hint: () => hintText(hints) };
}

/** A real click: mousedown (whose default the bar prevents, keeping focus), then click. */
export function click(b: HTMLElement): void {
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  b.dispatchEvent(down);
  if (!down.defaultPrevented) b.focus();
  b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}
