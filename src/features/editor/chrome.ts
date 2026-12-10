// The element bar, emphasis buttons, and status-bar key hints. Plain DOM, updated synchronously from
// the editor's view update, so the bar and the hints are right as soon as the selection changes.
import { Plugin, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ELEMENT_TYPES, type ElementType } from '../../core/model';
import { currentElement, EMPHASIS, setElement, transitionsFor } from './commands';
import { ELEMENT_LABELS, type TransitionKey } from './transitions';

const HINT_KEYS: { key: TransitionKey; label: string }[] = [
  { key: 'enter', label: 'Enter' },
  { key: 'tab', label: 'Tab' },
  { key: 'shiftTab', label: 'Shift+Tab' },
];

export interface ChromeTargets { toolbar: HTMLElement; hints: HTMLElement }

function button(label: string, cls: string, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  // Keep focus and the selection in the editor; the click then acts on them.
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', run);
  return b;
}

function build(targets: ChromeTargets, view: EditorView): (state: EditorState) => void {
  const run = (cmd: (s: EditorState, d: EditorView['dispatch']) => boolean) => () => {
    cmd(view.state, view.dispatch);
    view.focus();
  };
  const bar = document.createElement('div');
  bar.className = 'element-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Element');
  const elButtons = new Map<ElementType, HTMLButtonElement>();
  for (const t of ELEMENT_TYPES) {
    const b = button(ELEMENT_LABELS[t], 'el-button', run(setElement(t)));
    b.dataset.element = t;
    b.setAttribute('aria-pressed', 'false');
    elButtons.set(t, b);
    bar.append(b);
  }
  const marks = document.createElement('div');
  marks.className = 'emphasis-bar';
  marks.setAttribute('role', 'group');
  marks.setAttribute('aria-label', 'Emphasis');
  for (const [name, label, text] of [['bold', 'Bold', 'B'], ['italic', 'Italic', 'I'], ['underline', 'Underline', 'U']] as const) {
    const b = button(text, `mark-button mark-${name}`, run(EMPHASIS[name]));
    b.setAttribute('aria-label', label);
    marks.append(b);
  }
  const sep = document.createElement('div');
  sep.className = 'toolbar-sep';
  targets.toolbar.replaceChildren(bar, sep, marks);

  const hintSpans = HINT_KEYS.map(({ label }) => {
    const span = document.createElement('span');
    span.className = 'key-hint';
    const kbd = document.createElement('kbd');
    kbd.textContent = label;
    const sepText = document.createElement('span');
    sepText.className = 'visually-hidden';
    sepText.textContent = ':';
    const name = document.createElement('span');
    name.className = 'key-hint-target';
    span.append(kbd, sepText, ' ', name);
    return { span, name };
  });
  targets.hints.replaceChildren(...hintSpans.map((h) => h.span));

  return (state: EditorState) => {
    const current = currentElement(state);
    for (const [t, b] of elButtons) b.setAttribute('aria-pressed', String(t === current));
    const row = current ? transitionsFor(current) : null;
    HINT_KEYS.forEach(({ key }, i) => {
      hintSpans[i]!.name.textContent = row ? ELEMENT_LABELS[row[key]] : '';
    });
    targets.hints.dataset.element = current ?? '';
  };
}

/** The bar and hints are built when the editor view starts and removed when it stops. */
export function chromePlugin(targets: ChromeTargets): Plugin {
  return new Plugin({
    view: (view) => {
      const update = build(targets, view);
      update(view.state);
      return {
        update: (v) => update(v.state),
        destroy: () => {
          targets.toolbar.replaceChildren();
          targets.hints.replaceChildren();
        },
      };
    },
  });
}

/** The hints as read aloud and as shown: `Enter: Character, Tab: Parenthetical, Shift+Tab: Action`. */
export function hintText(hints: HTMLElement): string {
  return [...hints.querySelectorAll('.key-hint')].map((s) => (s.textContent ?? '').trim()).join(', ');
}
