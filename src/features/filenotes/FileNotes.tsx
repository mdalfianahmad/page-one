// File notes (US-012-AC6): a status bar indicator with the number of notes, and the list it opens.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { FileNote } from '../files/controller';

export function FileNotes({ notes, reveal }: { notes: readonly FileNote[]; reveal(note: FileNote): void }) {
  const [open, setOpen] = useState(false);
  if (notes.length === 0) return null;
  const bar = document.querySelector('footer.statusbar');
  const ui = (
    <div className="file-notes">
      <button type="button" className="file-notes-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        File notes: {notes.length}
      </button>
      {open && (
        <div className="file-notes-panel">
          <ul aria-label="File notes">
            {notes.map((n) => (
              <li key={`${n.line}:${n.reason}`}>
                <button type="button" onClick={() => reveal(n)}>{`Line ${n.line}: ${n.reason}`}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
  return bar ? createPortal(ui, bar) : ui;
}
