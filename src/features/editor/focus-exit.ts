// Leaving the script editor by keyboard (US-092-AC1). Tab is the element key inside the editor (US-020),
// so forward Tab cannot leave it. Esc then Tab moves focus to the next control after the editor.
// Tab on its own keeps changing the element type. Registered as "Leave the script editor" in
// src/commands/editor-keys.ts, so the shortcut list shows it.
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

const FOCUSABLE = 'button, input, textarea, select, a[href], [contenteditable="true"], [tabindex]';
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

/** The registry form of the key, read by the shortcut list: Esc, then Tab. */
export const LEAVE_EDITOR_KEYS = 'Escape Tab';

function tabbable(el: HTMLElement): boolean {
  if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled) return false;
  if (el.closest('[inert], [hidden]')) return false;
  if (el.parentElement?.closest('[contenteditable="true"]')) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && el.getClientRects().length > 0;
}

/** Moves focus to the first control after the editor in document order (wrapping to the first control). */
export function leaveEditor(view: EditorView): boolean {
  const all = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !view.dom.contains(el) && tabbable(el));
  const next = all.find((el) => view.dom.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) ?? all[0];
  if (!next) return false;
  next.focus();
  return true;
}

const armed = new WeakMap<EditorView, boolean>();

export const focusExitPlugin = new Plugin({
  props: {
    handleDOMEvents: {
      keydown(view, event) {
        if (MODIFIER_KEYS.has(event.key)) return false;
        const plain = !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
        if (event.key === 'Tab' && plain && armed.get(view)) {
          armed.delete(view);
          if (leaveEditor(view)) event.preventDefault();
          return true; // the editor's own Tab (change element) does not run
        }
        // An open autocomplete list takes Esc to close itself; that Esc does not arm the exit.
        const suggesting = document.querySelector('.autocomplete-list[role="listbox"]') !== null;
        if (event.key === 'Escape' && plain && !suggesting) armed.set(view, true);
        else armed.delete(view);
        return false;
      },
      blur(view) {
        armed.delete(view);
        return false;
      },
      mousedown(view) {
        armed.delete(view);
        return false;
      },
    },
  },
});
