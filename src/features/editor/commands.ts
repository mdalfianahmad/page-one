// Editor commands. Element transitions are looked up in the data table (transitions.ts).
import { baseKeymap, chainCommands, toggleMark } from 'prosemirror-commands';
import { keymap } from 'prosemirror-keymap';
import { Fragment, Slice, type MarkType, type Node as PMNode, type ResolvedPos } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { ElementType } from '../../core/model';
import { ownStep, redoScript, undoScript } from './history';
import { schema, type ElementAttrs } from './schema';
import { TRANSITIONS, type ScriptType, type TransitionKey, type TransitionRow } from './transitions';

export const SCRIPT_TYPE: ScriptType = 'film';

/** The element line holding the cursor (the selection head), or null. */
export function currentLine(state: EditorState): { node: PMNode; pos: number } | null {
  const $h: ResolvedPos = state.selection.$head;
  if ($h.depth < 1) return null;
  const node = $h.node(1);
  return node.type === schema.nodes.element ? { node, pos: $h.before(1) } : null;
}

export function currentElement(state: EditorState): ElementType | null {
  const line = currentLine(state);
  return line ? (line.node.attrs.type as ElementType) : null;
}

export function transitionsFor(type: ElementType, scriptType: ScriptType = SCRIPT_TYPE): TransitionRow {
  return TRANSITIONS[scriptType][type];
}

function retype(tr: Transaction, pos: number, node: PMNode, type: ElementType): void {
  if (node.attrs.type !== type) tr.setNodeMarkup(pos, null, { ...(node.attrs as ElementAttrs), type });
}

/** Sets every element line in the selection to `type` (US-021). Keeps the selection. */
export function setElement(type: ElementType): Command {
  return (state, dispatch) => {
    const { from, to } = state.selection;
    const tr = state.tr;
    state.doc.nodesBetween(from, to === from ? Math.min(to + 1, state.doc.content.size) : to, (node, pos) => {
      if (node.type === schema.nodes.element) retype(tr, pos, node, type);
      return false;
    });
    if (!tr.docChanged) return true;
    dispatch?.(ownStep(tr));
    return true;
  };
}

/** Converts the line holding the cursor to the table's target for `key`. */
function convertLine(key: TransitionKey): Command {
  return (state, dispatch) => {
    const line = currentLine(state);
    if (!line) return true; // Tab never leaves the editor, even with nothing to convert
    const target = transitionsFor(line.node.attrs.type as ElementType)[key];
    const tr = state.tr;
    retype(tr, line.pos, line.node, target);
    if (tr.docChanged) dispatch?.(ownStep(tr).scrollIntoView());
    return true;
  };
}

export const tab = convertLine('tab');
export const shiftTab = convertLine('shiftTab');

function newLineAttrs(type: ElementType): ElementAttrs {
  return { type, id: null, block: null, summary: null, storyline: null, fixed: false };
}

/** Enter: a new line of the table's target; on an empty line, converts that line. */
export const enter: Command = (state, dispatch) => {
  const line = currentLine(state);
  if (!line) return false;
  const row = transitionsFor(line.node.attrs.type as ElementType);
  if (line.node.content.size === 0 && state.selection.empty) return convertLine('enterEmpty')(state, dispatch);
  const tr = state.tr;
  if (!state.selection.empty) tr.deleteSelection();
  const $pos = tr.selection.$head;
  if ($pos.parentOffset === 0 && $pos.parent.content.size > 0) {
    // Decision: Enter at the start of a line with text opens an empty line of the same element above
    // and keeps the writer's text (and its element) where it is.
    tr.insert($pos.before(), schema.nodes.element.create(newLineAttrs($pos.parent.attrs.type as ElementType)));
  } else {
    const at = $pos.pos;
    tr.split(at, 1, [{ type: schema.nodes.element, attrs: newLineAttrs(row.enter) }]);
    tr.setSelection(TextSelection.create(tr.doc, at + 2));
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Backspace on an empty `()` Parenthetical returns the line to an empty Dialog (US-024-AC3). */
export const backspaceParenthetical: Command = (state, dispatch) => {
  const line = currentLine(state);
  if (!line || line.node.attrs.type !== 'parenthetical' || line.node.textContent !== '()' || !state.selection.empty) return false;
  const tr = state.tr;
  tr.setNodeMarkup(line.pos, null, { ...(line.node.attrs as ElementAttrs), type: 'dialog' });
  tr.delete(line.pos + 1, line.pos + 1 + line.node.content.size);
  tr.setSelection(TextSelection.create(tr.doc, line.pos + 1));
  dispatch?.(ownStep(tr));
  return true;
};

const isBeat = (node: PMNode | null | undefined): boolean =>
  !!node && node.type === schema.nodes.opaque && (node.attrs.block as { kind?: string } | null)?.kind === 'beat';

/**
 * Beats are hidden on the Script canvas (owner decision), so Backspace at the start of the line after a
 * beat, or Delete at the end of the line before one, must not remove it unseen: the key does nothing.
 */
export const keepBeatBackward: Command = (state) => {
  const { $head, empty } = state.selection;
  if (!empty || $head.depth < 1 || $head.parentOffset !== 0) return false;
  return isBeat(state.doc.resolve($head.before(1)).nodeBefore);
};

export const keepBeatForward: Command = (state) => {
  const { $head, empty } = state.selection;
  if (!empty || $head.depth < 1 || $head.parentOffset !== $head.parent.content.size) return false;
  return isBeat(state.doc.resolve($head.after(1)).nodeAfter);
};

/**
 * The element line beyond the hidden beats next to the cursor's line, in direction `dir`, or null when the
 * cursor's line has no hidden beat on that side.
 */
function lineBeyondBeats(state: EditorState, dir: 1 | -1): { node: PMNode; pos: number } | null {
  const { $head } = state.selection;
  if ($head.depth < 1) return null;
  const index = $head.index(0);
  const doc = state.doc;
  let i = index + dir;
  if (i < 0 || i >= doc.childCount || !isBeat(doc.child(i))) return null;
  while (i >= 0 && i < doc.childCount && isBeat(doc.child(i))) i += dir;
  if (i < 0 || i >= doc.childCount || doc.child(i).type !== schema.nodes.element) return null;
  let pos = 0;
  for (let k = 0; k < i; k++) pos += doc.child(k).nodeSize;
  return { node: doc.child(i), pos };
}

/**
 * Arrow keys past a hidden beat (owner decision: beats are not shown on the Script canvas). Some engines
 * stop the caret at a hidden non-editable block, so the move is made here: Left and Right go to the end or
 * start of the line beyond the beat; Up and Down keep the caret's horizontal position on that line.
 */
function arrowPastBeat(dir: 1 | -1, vertical: boolean): Command {
  return (state, dispatch, view) => {
    const { $head, empty } = state.selection;
    if (!empty || $head.depth < 1) return false;
    if (vertical) {
      if (!view || !view.endOfTextblock(dir > 0 ? 'down' : 'up')) return false;
    } else if ($head.parentOffset !== (dir > 0 ? $head.parent.content.size : 0)) return false;
    const target = lineBeyondBeats(state, dir);
    if (!target) return false;
    const start = target.pos + 1;
    const end = start + target.node.content.size;
    let at = dir > 0 ? start : end;
    if (vertical && view) {
      try {
        const x = view.coordsAtPos($head.pos).left;
        const dom = view.nodeDOM(target.pos) as HTMLElement | null;
        const box = dom?.getBoundingClientRect();
        if (box && box.height > 0) {
          const y = dir > 0 ? box.top + Math.min(8, box.height / 2) : box.bottom - Math.min(8, box.height / 2);
          const hit = view.posAtCoords({ left: x, top: y });
          if (hit) at = Math.min(end, Math.max(start, hit.pos));
        }
      } catch {
        // No layout (a test document): keep the line's start or end.
      }
    }
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, at)).scrollIntoView());
    return true;
  };
}

export const hiddenBeatKeys = keymap({
  ArrowDown: arrowPastBeat(1, true),
  ArrowUp: arrowPastBeat(-1, true),
  ArrowRight: arrowPastBeat(1, false),
  ArrowLeft: arrowPastBeat(-1, false),
});

/** `(` as the first character of an empty Dialog line starts a Parenthetical `()` (US-024-AC1). */
export function autoParenthetical(view: EditorView, from: number, to: number, text: string): boolean {
  const state = view.state;
  if (text !== '(' || from !== to) return false;
  const line = currentLine(state);
  if (!line || line.node.attrs.type !== 'dialog' || line.node.content.size !== 0) return false;
  const tr = state.tr;
  tr.setNodeMarkup(line.pos, null, { ...(line.node.attrs as ElementAttrs), type: 'parenthetical' });
  tr.insertText('()', line.pos + 1);
  tr.setSelection(TextSelection.create(tr.doc, line.pos + 2));
  view.dispatch(ownStep(tr));
  return true;
}

export function toggleEmphasis(mark: MarkType): Command {
  const toggle = toggleMark(mark);
  return (state, dispatch) => toggle(state, dispatch && ((tr) => dispatch(ownStep(tr))));
}

export const EMPHASIS = {
  bold: toggleEmphasis(schema.marks.bold),
  italic: toggleEmphasis(schema.marks.italic),
  underline: toggleEmphasis(schema.marks.underline),
};

/** The editor's own key bindings (ProseMirror names). The shortcut list (US-092-AC3) must list every `Mod-` one. */
export const EDITOR_KEY_BINDINGS: Readonly<Record<string, Command>> = {
  Enter: enter,
  Tab: tab,
  'Shift-Tab': shiftTab,
  Backspace: backspaceParenthetical,
  'Mod-b': EMPHASIS.bold,
  'Mod-i': EMPHASIS.italic,
  'Mod-u': EMPHASIS.underline,
  'Mod-z': undoScript,
  'Mod-Shift-z': redoScript,
  'Mod-Shift-Z': redoScript,
  'Mod-y': redoScript,
};

export const editorKeymap = keymap(EDITOR_KEY_BINDINGS);

/** ProseMirror's base keys, with every key that deletes backward or forward first keeping a hidden beat. */
export const baseKeys = keymap(
  Object.fromEntries(
    Object.entries(baseKeymap).map(([key, cmd]) => [
      key,
      cmd === baseKeymap.Backspace ? chainCommands(keepBeatBackward, cmd) : cmd === baseKeymap.Delete ? chainCommands(keepBeatForward, cmd) : cmd,
    ]),
  ),
);

// ---- Copy and paste (US-028) ----

/** Pasted lines are new lines: no ids, no original block; other blocks (beats, notes) are not pasted. */
export function transformPasted(slice: Slice): Slice {
  const nodes: PMNode[] = [];
  slice.content.forEach((n) => {
    if (n.type === schema.nodes.element) nodes.push(n.type.create(newLineAttrs(n.attrs.type as ElementType), n.content, n.marks));
  });
  return new Slice(Fragment.fromArray(nodes), Math.min(slice.openStart, 1), Math.min(slice.openEnd, 1));
}

/** Plain text from another program: each non-empty line is one Action line. */
export function parsePlainText(text: string): Slice {
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim().length > 0);
  const nodes = lines.map((l) => schema.nodes.element.create(newLineAttrs('action'), schema.text(l)));
  return nodes.length <= 1 ? new Slice(Fragment.fromArray(nodes), 1, 1) : new Slice(Fragment.fromArray(nodes), 0, 0);
}

/** One line pastes into the current line; several lines paste as whole lines of their own elements. */
export function pasteSlice(state: EditorState, slice: Slice): Transaction {
  const tr = state.tr;
  const lines = slice.content.childCount;
  if (lines <= 1) {
    tr.replaceSelection(lines === 1 ? new Slice(slice.content, 1, 1) : slice);
    return ownStep(tr.scrollIntoView());
  }
  const closed = new Slice(slice.content, 0, 0);
  const line = currentLine(state);
  if (line && state.selection.empty && line.node.content.size === 0) {
    tr.replaceWith(line.pos, line.pos + line.node.nodeSize, slice.content);
    tr.setSelection(TextSelection.near(tr.doc.resolve(line.pos + slice.content.size - 1), -1));
  } else {
    tr.replaceSelection(closed);
  }
  return ownStep(tr.scrollIntoView());
}

export function handlePaste(view: EditorView, _event: ClipboardEvent, slice: Slice): boolean {
  view.dispatch(pasteSlice(view.state, slice));
  return true;
}
