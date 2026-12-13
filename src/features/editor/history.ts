// The one undo history of the script. Everything that changes the script (typing, element changes,
// emphasis, pastes, and later the Outline and outside changes) goes through this plugin, so undo
// and redo walk a single list. Do not create another `history()`.
import { closeHistory, history, redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { EditorState, Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ALLOW_BEAT_REMOVAL } from './beat-guard';

export const scriptHistory = history({ depth: 1000, newGroupDelay: 500 });

/** Meta key: the history closes after this transaction, so the next change is a separate undo step. */
export const CLOSE_AFTER = 'pageone-close-after';

/** Marks a transaction as one undo step on its own (closed before and after). */
export function ownStep(tr: Transaction): Transaction {
  return closeHistory(tr).setMeta(CLOSE_AFTER, true);
}

export const undoScript = undo;
export const redoScript = redo;
export const canUndo = (state: EditorState) => undoDepth(state) > 0;
export const canRedo = (state: EditorState) => redoDepth(state) > 0;

/**
 * Applies a change made outside the editor (Outline, outside file change) as one undo step. Such a change
 * may remove beats on purpose (US-051-AC4), so the hidden-beat guard (beat-guard.ts) lets it through.
 */
export function applyAsOneStep(view: EditorView, build: (tr: Transaction) => Transaction): void {
  view.dispatch(ownStep(build(view.state.tr)).setMeta(ALLOW_BEAT_REMOVAL, true));
}
