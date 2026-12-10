// What the Outline's controls do, bound to the editor of the open script.
import type { EditorView } from 'prosemirror-view';
import type { BeatInfo, BlockId } from '../../core/model';
import { applyTemplate, deleteBeat, insertBeat, moveBeat, redo, setSummary, undo, updateBeat } from './ops';

export interface OutlineActions {
  applyTemplate(templateId: string): void;
  insertBeat(before: BlockId | null): void;
  renameBeat(id: BlockId, title: string): void;
  describeBeat(id: BlockId, description: string): void;
  moveBeat(id: BlockId, direction: -1 | 1): void;
  deleteBeat(id: BlockId): void;
  /** US-052-AC1: only a beat with at least one scene; a beat with none keeps its note as it is (AC3). */
  setDone(beat: BeatInfo, done: boolean): void;
  setSummary(sceneId: BlockId, summary: string): void;
  writeThisBeat(beatId: BlockId): void;
  undo(): void;
  redo(): void;
}

/** A beat title, description, or scene summary is one line in the file: a line break becomes a space. */
export const oneLine = (text: string): string => text.replace(/\r\n|\r|\n/g, ' ').trim();

export function outlineActions(view: () => EditorView | null, write: (beatId: BlockId) => void = () => {}): OutlineActions {
  const run = (f: (v: EditorView) => void) => {
    const v = view();
    if (v && v.editable) f(v); // a read-only script is not changed from the Outline either
  };
  return {
    applyTemplate: (id) => run((v) => applyTemplate(v, id)),
    insertBeat: (before) => run((v) => insertBeat(v, before)),
    renameBeat: (id, title) => run((v) => (oneLine(title) ? updateBeat(v, id, { title: oneLine(title) }) : undefined)),
    describeBeat: (id, description) => run((v) => updateBeat(v, id, { description: oneLine(description) })),
    moveBeat: (id, direction) => run((v) => moveBeat(v, id, direction)),
    deleteBeat: (id) => run((v) => deleteBeat(v, id)),
    setDone: (beat, done) => run((v) => (beat.sceneIds.length > 0 ? updateBeat(v, beat.id, { done }) : undefined)),
    setSummary: (id, summary) => run((v) => setSummary(v, id, oneLine(summary))),
    writeThisBeat: write,
    undo: () => run((v) => void undo(v)),
    redo: () => run((v) => void redo(v)),
  };
}
