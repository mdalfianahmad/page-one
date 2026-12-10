// Optional act breaks. They are off unless the writer turns them on or the script already has acts;
// nothing in the app needs acts or assumes how many there are.
import { useState } from 'react';
import type { BlockId } from '../../core/model';
import type { ActActions } from './actions';
import type { ActInfo } from './store';

export function ActToggle({ on, locked, onChange }: { on: boolean; locked: boolean; onChange(on: boolean): void }) {
  return (
    <button
      type="button"
      className="act-toggle"
      aria-label="Act breaks"
      aria-pressed={on}
      disabled={locked}
      title={locked ? 'Remove the act breaks to turn them off' : undefined}
      onClick={() => onChange(!on)}
    >
      {`Act breaks: ${on ? 'On' : 'Off'}`}
    </button>
  );
}

/** An act heading in the Outline. */
export function ActRow({ act, acts }: { act: ActInfo; acts: ActActions }) {
  return (
    <div className="act-row" data-act={act.id}>
      <h2 className="act-heading">
        <span className="section-label">Act</span> <span className="act-title">{act.title}</span>
      </h2>
      <button type="button" aria-label={`Remove act break ${act.title}`} onClick={() => acts.remove(act.id)}>
        Remove
      </button>
    </div>
  );
}

/** Between two beats: insert a named act break above the beat below. */
export function ActInsert({ beatId, beatNumber, acts }: { beatId: BlockId; beatNumber: number; acts: ActActions }) {
  const [naming, setNaming] = useState(false);
  const done = (value: string | null) => {
    setNaming(false);
    if (value !== null && value.trim()) acts.insert(beatId, value);
  };
  return (
    <div className="act-insert">
      {naming ? (
        <input
          type="text"
          className="act-name"
          aria-label="Act name"
          placeholder="Act name"
          autoFocus
          onBlur={(e) => done(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              done(e.currentTarget.value);
            } else if (e.key === 'Escape') done(null);
          }}
        />
      ) : (
        <button type="button" aria-label={`Insert act break above beat ${beatNumber}`} onClick={() => setNaming(true)}>
          + Act break
        </button>
      )}
    </div>
  );
}
